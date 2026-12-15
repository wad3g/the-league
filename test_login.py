"""Offline tests. No Yahoo access, Keychain changes or port required."""
import io
import json
import ssl
import tempfile
import threading
import unittest
from contextlib import contextmanager
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import parse_qs,urlsplit

import callback_tls
import login


class Tests(unittest.TestCase):
    def test_tls(self):
        with tempfile.TemporaryDirectory() as d:
            cert,key=callback_tls.generate(Path(d))
            self.assertEqual(key.stat().st_mode & 0o777,0o600)
            host=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            host.load_cert_chain(cert,key)
            client=ssl.create_default_context(cafile=str(Path(d)/'callback-root.pem'))
            ci,co,si,so=[ssl.MemoryBIO() for i in range(4)]
            c=client.wrap_bio(ci,co,server_hostname='localhost')
            s=host.wrap_bio(si,so,server_side=True)
            done=set()
            for i in range(12):
                for side,out,other in [(c,co,si),(s,so,ci)]:
                    try:
                        side.do_handshake()
                        done.add(side)
                    except ssl.SSLWantReadError:
                        pass
                    if out.pending:
                        other.write(out.read())
                if len(done)==2: break
            self.assertEqual(len(done),2)
            self.assertNotEqual(c.getpeercert()['issuer'],c.getpeercert()['subject'])
            self.assertIn('The League localhost only',str(c.getpeercert()['issuer']))
            c.write(b'GET /health HTTP/1.1')
            si.write(co.read())
            self.assertEqual(s.read(512),b'GET /health HTTP/1.1')

    def test_handler(self):
        server=SimpleNamespace(state='nonce',received=threading.Event(),lock=threading.Lock(),nonce=b'test-value')
        def get(path):
            class Connection:
                def makefile(self,*args):
                    return io.BytesIO(('GET '+path+' HTTP/1.1\r\nHost: localhost:8080\r\n\r\n').encode())
                def sendall(self,b): output.write(b)
            output=io.BytesIO()
            login.Callback(Connection(),('127.0.0.1',8080),server)
            return output.getvalue()
        self.assertTrue(get('/health').endswith(b'test-value'))
        self.assertIn(b'400',get('/callback?state=other&code=never'))
        self.assertFalse(server.received.is_set())
        self.assertIn(b'200',get('/callback?state=nonce&code=example'))
        self.assertEqual(server.code,'example')
        self.assertIn(b'409',get('/callback?state=nonce&code=second'))
        self.assertEqual(server.code,'example')

    def test_fail_closed(self):
        with patch('login.listener',side_effect=PermissionError()),patch('login.webbrowser.open') as browser:
            with self.assertRaises(PermissionError):
                login.request_code('id','nonce',login.CALLBACK)
            browser.assert_not_called()

    def test_redirect(self):
        events=[]
        @contextmanager
        def fake_listener(state):
            events.append('verified')
            arrived=threading.Event()
            arrived.set()
            yield SimpleNamespace(code='abc',error=None,received=arrived)
        def open_url(url):
            events.append('browser')
            self.assertEqual(parse_qs(urlsplit(url).query)['redirect_uri'],['https://localhost:8080/callback'])
            return True
        def token(req,**kwargs):
            self.assertEqual(parse_qs(req.data.decode())['redirect_uri'],['https://localhost:8080/callback'])
            return io.BytesIO(json.dumps({'access_token':'dummy'}).encode())
        with patch('login.listener',fake_listener),patch('login.webbrowser.open',open_url),patch('login.urlopen',token),patch('login.credentials',return_value=('id','fake')):
            self.assertEqual(login.auth(),'dummy')
            self.assertEqual(events,['verified','browser'])


if __name__=='__main__':
    unittest.main()
