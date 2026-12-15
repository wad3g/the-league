import hashlib,json,sqlite3,tempfile,unittest,zipfile
from pathlib import Path
from unittest.mock import patch
import build,yahoo,serve
import xml.etree.ElementTree as ET

class Book(unittest.TestCase):
    def test_selection(self):
        for name in yahoo.names[1:]:
            self.assertTrue(yahoo.selected(2007,name,'head'))
            self.assertFalse(yahoo.selected(2008,name,'head'))
        self.assertTrue(yahoo.selected(2008,' the league ','head'))
        self.assertFalse(yahoo.selected(2025,'The League','point'))
        self.assertFalse(yahoo.selected(2025,'Other','head'))

    def test_export(self):
        with tempfile.TemporaryDirectory() as d:
            out=Path(d)
            build.build(build.sample(),True,out)
            with zipfile.ZipFile(out/'league-data.zip') as z:
                meta=json.loads(z.read('manifest.json'))
                for k,v in meta['sha256'].items():
                    self.assertEqual(hashlib.sha256(z.read(k)).hexdigest(),v)
                z.extract('league.sqlite',out)
            con=sqlite3.connect(out/'league.sqlite')
            self.assertEqual(con.execute('pragma integrity_check').fetchone(),('ok',))
            self.assertFalse(con.execute('pragma foreign_key_check').fetchall())
            self.assertEqual(con.execute("select count(*),sum(result='W'),sum(result='L') from results").fetchone(),(768,384,384))
            self.assertEqual(con.execute('select sum(finish=1),sum(finish=2),sum(finish=3),sum(playoffs) from teams').fetchone(),(6,6,6,24))
            self.assertEqual(con.execute('select sum(wins),sum(losses) from rivals').fetchone(),(384,384))
            con.close()

    def test_mock_import(self):
        leagues='<root><league><season>2024</season><name>The League</name><league_key>x</league_key><is_finished>1</is_finished><scoring_type>head</scoring_type><start_week>1</start_week><end_week>1</end_week><current_week>1</current_week></league></root>'
        teams=''.join(f'<team><team_key>key{i}</team_key><name>Team {i}</name><managers><manager><guid>secret{i}</guid><nickname>Unknown</nickname></manager></managers><team_standings><rank>{i}</rank></team_standings><team_points><total>90</total></team_points></team>' for i in (1,2))
        standings='<root><standings><teams>'+teams+'</teams></standings></root>'
        board='<root><matchup><status>postevent</status><is_playoffs>1</is_playoffs><winner_team_key>key2</winner_team_key><teams>'+teams+'</teams></matchup></root>'
        with tempfile.TemporaryDirectory() as d,patch.object(yahoo,'private',Path(d)),patch.object(build,'PRIVATE',Path(d)),patch.object(yahoo,'api',side_effect=[ET.fromstring(x) for x in (leagues,standings,board)]):
            seasons=yahoo.collect()
            build.review(seasons)
            (Path(d)/'archive.json').write_text(json.dumps(seasons))
            with self.assertRaises(ValueError): build.load()
            for i,t in enumerate(seasons[0]['teams'].values()): t['manager']=f'Owner {i}'
            data,warnings=build.compile_data(seasons,False)
            self.assertEqual(data['games'][0][-1],data['teams'][1][0])
            self.assertNotIn('secret',json.dumps(data))
            self.assertNotIn('key2',json.dumps(data))
            self.assertEqual(set(serve.FILES),{'/','/league-data.zip'})
    def test_duplicate(self):
        archive=build.sample()
        archive[0]['games'].append(archive[0]['games'][0])
        with self.assertRaises(ValueError): build.compile_data(archive,True)

if __name__=='__main__': unittest.main()
