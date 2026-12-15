import io
import json
import sqlite3
import unittest
import zipfile
from unittest.mock import patch
from urllib.error import HTTPError

import build
import serve
import yahoo


class Dashboard(unittest.TestCase):
    def test_league_names(self):
        self.assertTrue(yahoo.selected(2026,'THE League™ 2026','head'))
        self.assertFalse(yahoo.selected(2026,'THE League™ 2025','head'))
        self.assertFalse(yahoo.selected(2026,'The League II','head'))

    def test_results(self):
        con=sqlite3.connect(':memory:')
        self.addCleanup(con.close)
        con.executescript(build.SCHEMA)
        con.executemany('INSERT INTO teams(team_id, season) VALUES (?,2026)',[(k,) for k in 'abcd'])
        con.executemany('INSERT INTO games VALUES (?,2026,?,?,?,?,?,?,?)',[
            ('g1',1,'Regular','a','b',10,12,'b'),
            ('g2',1,'Regular','c','d',12,15,'d'),
            ('g3',2,'Regular','a','b',30,9,'a'),
            ('g4',3,'Playoffs','a','b',6,6,None),
            ('g5',3,'Consolation','c','d',4,7,'d')])
        self.assertEqual(con.execute('SELECT count(*) FROM results').fetchone(),(10,))
        self.assertEqual(con.execute("SELECT count(*) FROM results WHERE result='T'").fetchone(),(2,))
        self.assertEqual(con.execute("SELECT sum(pf),sum(pa) FROM results WHERE phase='Regular'").fetchone(),(88,88))

    def test_errors(self):
        for body,key in [('This application is not authorized','app'),('ACCOUNT_NOT_AUTHORIZED','account')]:
            err=HTTPError('https://example.org/users;login',403,'Denied',{},io.BytesIO((body+' private-value').encode()))
            msg=yahoo.api_error(err)
            self.assertIn('denied this '+key,msg)
            self.assertNotIn('private-value',msg)

    def test_bind(self):
        with patch('serve.subprocess.check_output',return_value='192.168.0.1'):
            with self.assertRaises(SystemExit):
                serve.tailscale_ip()

    def test_routes(self):
        def get(path):
            output=io.BytesIO()
            class Connection:
                def makefile(self,*args):
                    return io.BytesIO(('GET '+path+' HTTP/1.1\r\nHost: test\r\n\r\n').encode())
                def sendall(self,b): output.write(b)
            with patch.object(serve.Handler,'log_message'):
                serve.Handler(Connection(),('127.0.0.1',8080),None)
            return output.getvalue()
        with patch.object(serve,'ROOT',build.ROOT/'demo'):
            self.assertIn(b'200 OK',get('/'))
            self.assertIn(b'application/zip',get('/league-data.zip'))
            for route in ['/private/manager-review.csv','/manager-review.html','/private/archive.json','/../private/owners.csv','/yahoo.py','/%2e%2e/']:
                self.assertIn(b'404 Not Found',get(route))
