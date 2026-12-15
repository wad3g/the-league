"""Yahoo authorization on the owner's Mac. No token persistence."""
import base64
import getpass
import json
import secrets
import ssl
import subprocess
import threading
from contextlib import contextmanager
from http.client import HTTPSConnection
import callback_tls
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen

CALLBACK = 'https://localhost:8080/callback'
PRIVATE = Path(__file__).resolve().parent / 'private'
ACCESS = ('Check Fantasy Sports read permission and approval for this app at '
          'https://sports.yahoo.com/developer/ .')


def credentials():
    path = Path.home() / 'Downloads/.env-fantasy.rtf'
    raw = subprocess.check_output(['textutil', '-convert', 'txt', '-stdout', path]).decode()
    config = {}
    for line in raw.splitlines():
        name, sep, value = line.partition('=')
        name = name.strip().upper().replace('-', '_')
        if sep and name in ('CLIENT_ID', 'CLIENT_SECRET'):
            if name in config:
                raise ValueError('Duplicate ' + name + ' in credentials file.')
            config[name] = value.strip().strip('"\'“”')
    for key in ('CLIENT_ID', 'CLIENT_SECRET'):
        val = config.get(key, '')
        if not val or not val.isascii() or any(c.isspace() for c in val):
            raise ValueError('Check ' + key + ' in ' + str(path))
    return config['CLIENT_ID'], config['CLIENT_SECRET']


def authorization_url(client, state, uri):
    # Use permissions configured for the Yahoo application.
    params = dict(client_id=client, response_type='code', redirect_uri=uri, state=state)
    return 'https://api.login.yahoo.com/oauth2/request_auth?' + urlencode(params)


def extract_code(url, state):
    parts = urlsplit(url)
    if parts.scheme != 'https' or parts.netloc != 'localhost:8080' or parts.path != '/callback' or parts.fragment:
        raise ValueError('Expected the complete localhost callback URL. Do not paste a Yahoo login page.')
    args = parse_qs(parts.query)
    if args.get('state') != [state]:
        raise ValueError('Wrong or missing login state. Use the tab opened by this run.')
    if 'error' in args:
        error = args['error'][0]
        raise ValueError({'access_denied':'Yahoo access was declined.',
                          'invalid_scope':ACCESS, 'invalid_request':'Verify the registered redirect URI.'}
                         .get(error, 'Yahoo declined the authorization request. ' + ACCESS))
    if len(args.get('code', [])) != 1:
        raise ValueError('No authorization code in callback. ' + ACCESS)
    return args['code'][0]


class Callback(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # never log a callback query

    def do_GET(self):
        if self.headers.get('Host') != 'localhost:8080':
            self.send_error(400)
            return
        if self.path == '/health':
            self.send_response(200)
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            self.wfile.write(self.server.nonce)
            return
        if not self.path.startswith('/callback?'):
            self.send_error(404)
            return
        url = 'https://localhost:8080' + self.path
        if parse_qs(urlsplit(url).query).get('state') != [self.server.state]:
            self.send_error(400,'Wrong login state')
            return
        try:
            code = extract_code(url, self.server.state)
            error = None
        except ValueError as exc:
            error = str(exc)
            code = None
        with self.server.lock:
            if self.server.received.is_set():
                self.send_error(409)
                return
            self.server.code, self.server.error = code, error
            self.server.received.set()
        self.send_response(200 if code else 400)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(b'<script>history.replaceState(null,"","/callback")</script>Return to Terminal to check the import.')


class LocalServer(ThreadingHTTPServer):
    # Do the TLS handshake in the worker, so speculative connections cannot stall login.
    def finish_request(self, sock, addr):
        sock.settimeout(5)
        try:
            with self.tls.wrap_socket(sock,server_side=True) as secure:
                super().finish_request(secure,addr)
        except (OSError,ssl.SSLError):
            pass

    def handle_error(self, request, client_address):
        print('Callback failed. Retry sign-in from Terminal.')


def probe(server):
    context = ssl.create_default_context()
    context.load_verify_locations(cafile=str(callback_tls.ROOT if callback_tls.ROOT.exists() else callback_tls.CERT))
    if hasattr(ssl,'VERIFY_X509_PARTIAL_CHAIN'):
        context.verify_flags |= ssl.VERIFY_X509_PARTIAL_CHAIN
    conn = HTTPSConnection('localhost',8080,timeout=5,context=context)
    try:
        conn.request('GET','/health')
        result = conn.getresponse()
        if result.status != 200 or result.read() != server.nonce:
            raise ValueError('The service answering on localhost:8080 is not this importer.')
    finally:
        conn.close()


@contextmanager
def listener(state):
    with LocalServer(('127.0.0.1',8080),Callback) as server:
        server.tls = callback_tls.prepare()
        server.nonce = secrets.token_hex(16).encode()
        server.lock = threading.Lock()
        server.state = state
        server.code = server.error = None
        server.received = threading.Event()
        worker = threading.Thread(target=server.serve_forever, args=(0.1,),daemon=True)
        worker.start()
        try:
            probe(server)
            print('Verified HTTPS listener on', CALLBACK,flush=True)
            yield server
        finally:
            server.shutdown()
            worker.join()


def request_code(client,state,uri):
    if uri == 'oob':
        if not webbrowser.open(authorization_url(client,state,uri)):
            raise ValueError('Could not open Yahoo.')
        code = getpass.getpass('Yahoo verification code: ').strip()
        if not code:
            raise ValueError('Missing verification code.')
        return code
    with listener(state) as server:
        print('Opening Yahoo. Verify the requested access. Waiting up to five minutes.')
        if not webbrowser.open(authorization_url(client,state,uri)):
            raise ValueError('Could not open the browser. Run from Terminal on your Mac.')
        if not server.received.wait(300):
            raise ValueError('No callback received. If Yahoo reports invalid redirect uri, check the exact URI for the app matching your client ID: '+CALLBACK)
        if server.error:
            raise ValueError(server.error)
        return server.code


def auth(oob=False):
    client, secret = credentials()
    uri = 'oob' if oob else CALLBACK
    code = request_code(client,secrets.token_urlsafe(32),uri)
    basic = base64.b64encode((client + ':' + secret).encode()).decode()
    payload = urlencode(dict(code=code, redirect_uri=uri, grant_type='authorization_code')).encode()
    req = Request('https://api.login.yahoo.com/oauth2/get_token', payload, {'Authorization':'Basic '+basic})
    try:
        with urlopen(req, timeout=30) as response:
            return json.load(response)['access_token']
    except HTTPError as exc:
        raise ValueError(f'Token exchange failed (HTTP {exc.code}). Check the credentials and retry with a fresh code.') from None
