"""Loopback TLS for the Yahoo importer. No trust changes without interactive consent."""
import getpass
import re
import ssl
import subprocess
import sys
from pathlib import Path

PRIVATE = Path(__file__).resolve().parent / 'private'
CERT = PRIVATE/'localhost.pem'
KEY = PRIVATE/'localhost-key.pem'
ROOT = PRIVATE/'callback-root.pem'
CONFIG = """[req]
prompt = no
distinguished_name = subject
x509_extensions = server
[subject]
CN = localhost
[root]
basicConstraints = critical,CA:TRUE,pathlen:0
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
nameConstraints = critical,permitted;DNS:localhost
[server]
authorityKeyIdentifier = keyid:always
subjectKeyIdentifier = hash
subjectAltName = DNS:localhost
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature,keyEncipherment
extendedKeyUsage = serverAuth
"""


def generate(folder):
    folder.mkdir(mode=0o700, exist_ok=True)
    cert, key = folder/'localhost.pem', folder/'localhost-key.pem'
    root = folder/'callback-root.pem'
    if cert.exists() or key.exists() or root.exists():
        raise ValueError('Refusing to overwrite an existing certificate or key.')
    import tempfile
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        base = Path(tmp)
        config = base/'openssl.cnf'
        config.write_text(CONFIG)
        (base/'issuer.cnf').write_text(CONFIG.replace('CN = localhost', 'CN = The League localhost only'))
        def run(*args):
            subprocess.run(['/usr/bin/openssl',*args],check=True,capture_output=True,cwd=tmp)
        # The signing key exists only inside this disposable directory.
        run('req','-newkey','rsa:2048','-nodes','-x509','-sha256','-days','91',
            '-config','issuer.cnf','-extensions','root',
            '-keyout','signing-key','-out','ca.pem')
        run('req','-new','-newkey','rsa:2048','-nodes','-config','openssl.cnf',
            '-keyout','key','-out','server.csr')
        run('x509','-req','-sha256','-days','90','-in','server.csr','-CA','ca.pem',
            '-CAkey','signing-key','-CAcreateserial','-extfile','openssl.cnf',
            '-extensions','server','-out','cert')
        run('verify','-CAfile','ca.pem','cert')
        (base/'ca.pem').rename(root)
        (base/'key').chmod(0o600)
        (base/'key').rename(key)
        (base/'cert').rename(cert)
    return cert, key


def trust_check():
    args = ['/usr/bin/security','verify-cert','-v','-L','-p','ssl','-n','localhost','-c',str(CERT)]
    if ROOT.is_file():
        args.extend(['-c',str(ROOT)])
    result = subprocess.run(args,capture_output=True,text=True)
    match = re.search(r'Code=(-?\d+)', result.stdout + result.stderr)
    return result.returncode == 0, ('OSStatus '+match.group(1) if match else f'exit {result.returncode}')


def prepare():
    if not CERT.exists() and not KEY.exists():
        generate(PRIVATE)
    if not CERT.is_file() or not KEY.is_file():
        raise ValueError('Incomplete TLS pair in private/. Supply localhost.pem and localhost-key.pem.')
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(CERT,KEY)
    if sys.platform!='darwin':
        return context
    ok, detail = trust_check()
    if not ok:
        if not ROOT.is_file():
            raise ValueError('Supply a trusted localhost certificate pair or move the existing pair aside for setup.')
        subprocess.run(['/usr/bin/openssl','verify','-CAfile',str(ROOT),str(CERT)],check=True)
        subject = subprocess.check_output(['/usr/bin/openssl','x509','-in',str(ROOT),'-noout','-subject','-nameopt','RFC2253'],text=True)
        if subject.partition('=')[2].strip()!='CN=The League localhost only':
            raise ValueError('Legacy or unfamiliar issuer. Use a fresh project directory for the new TLS setup.')
        print('macOS trust check failed ('+detail+'). The local signing key was discarded.')
        subprocess.run(['/usr/bin/openssl','x509','-in',str(ROOT),'-noout','-subject','-fingerprint','-sha256'],check=True)
        print('Allow this issuer for SSL to localhost in your user Keychain?')
        answer=getpass.getpass('Type the word TRUST here (hidden), never a password. Enter cancels: ')
        if answer != 'TRUST':
            raise ValueError('No trust setting changed. Provide an existing trusted localhost certificate or retry.')
        result = subprocess.run(['/usr/bin/security','add-trusted-cert','-r','trustRoot','-p','ssl',
                                 '-s','localhost',str(ROOT)])
        if result.returncode:
            raise ValueError(f'Keychain trust request failed (exit {result.returncode}). See macOS message above.')
        ok, detail = trust_check()
        if not ok:
            raise ValueError('Keychain accepted the trust request but macOS verification failed ('+detail+'). Do not retry the password. Yahoo was not opened.')
        print('To remove this trust later run: security remove-trusted-cert private/callback-root.pem')
    return context
