"""Read-only server for two reviewed files behind private Tailscale Serve."""
import ipaddress
import shutil
import subprocess
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent/'public'
FILES={'/':('index.html','text/html; charset=utf-8'),'/league-data.zip':('league-data.zip','application/zip')}
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        selected=FILES.get(urlsplit(self.path).path)
        if selected is None:
            self.send_error(404)
            return
        filename,mime=selected
        data=(ROOT/filename).read_bytes()
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

def tailscale_cmd():
    return shutil.which('tailscale') or '/Applications/Tailscale.app/Contents/MacOS/Tailscale'


def tailscale_ip():
    cmd=tailscale_cmd()
    try:
        output=subprocess.check_output([cmd,'ip','-4'],text=True,timeout=10)
        ip=ipaddress.ip_address(output.strip())
    except (OSError, ValueError, subprocess.SubprocessError):
        raise SystemExit('Cannot get this Mac’s Tailscale address. Connect Tailscale and try again.') from None
    if ip not in ipaddress.ip_network('100.64.0.0/10'):
        raise SystemExit('No Tailscale IPv4 address, refusing to serve.')
    return str(ip)


def serve():
    import threading
    from http.client import HTTPConnection
    if not all((ROOT/f).is_file() for f,_ in FILES.values()):
        raise SystemExit('Run the Yahoo export and build the reviewed archive first.')
    tailscale_ip()
    with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
        port=server.server_port
        origin=f'http://127.0.0.1:{port}'
        worker=threading.Thread(target=server.serve_forever,daemon=True)
        worker.start()
        try:
            for path,(filename,_) in FILES.items():
                conn=HTTPConnection('127.0.0.1',port,timeout=5)
                try:
                    conn.request('GET',path)
                    response=conn.getresponse()
                    if response.status!=200 or response.read()!=(ROOT/filename).read_bytes():
                        raise SystemExit('Local dashboard check failed. Sharing stopped.')
                finally:
                    conn.close()
            print(f'Local check passed for both files at {origin}/',flush=True)
            print('Starting private Tailscale Serve. Use the address it prints below.')
            print('Anyone permitted to reach this port can download the archive. Keep this Mac awake. Ctrl-C stops sharing.',flush=True)
            # Foreground only. Do not reset other services or enable Funnel.
            result=subprocess.run([tailscale_cmd(),'serve','--http=8787',origin])
            if result.returncode:
                raise SystemExit(f'Tailscale Serve exited with status {result.returncode}.')
        except KeyboardInterrupt:
            print('Sharing stopped.')
        finally:
            server.shutdown()


if __name__=='__main__':
    serve()
