"""Compile reviewed seasons into an offline app and a portable research dataset."""
import csv
import io
import json
import hashlib
import random
import sqlite3
import sys
import zipfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PRIVATE = ROOT / 'private'


def sample():
    people = 'Avery Blair Casey Drew Ellis Frankie Gray Harper'.split()
    mascots = 'Foxes Hawks Comets Owls Bisons Sharks Wolves Bears'.split()
    rng = random.Random(2026)
    archive = []
    for year in range(2020, 2026):
        teams = {i: dict(manager=p, name=('North ' if year < 2023 else 'South ')+mascots[i],
                         playoff=False, rank=None) for i,p in enumerate(people)}
        games = []
        wins,points = defaultdict(int),defaultdict(int)
        def play(w,phase,a,b):
            x,y = rng.sample(range(6550,17500),2)
            best,other = (a,b) if x>y else (b,a)
            games.append([w,phase,a,b,x/100,y/100,best])
            if phase=='Regular':
                wins[best]+=1
                points[a]+=x
                points[b]+=y
            return best,other
        order = list(teams)
        for week in range(1,15):
            for i in range(4):
                play(week,'Regular',order[i],order[-1-i])
            order.insert(1,order.pop())
        seeds = sorted(teams,key=lambda i:(wins[i],points[i]),reverse=True)
        for i in seeds[:4]:
            teams[i]['playoff']=True
        for offset,phase in [(0,'Playoffs'),(4,'Consolation')]:
            a,b,c,d=seeds[offset:offset+4]
            e,f=play(15,phase,a,d)
            g,h=play(15,phase,b,c)
            for rank,i in enumerate(play(16,phase,e,g)+play(16,phase,f,h),offset+1):
                teams[i]['rank']=rank
        archive.append(dict(year=year,name='Sample League',teams=teams,games=games,done=True))
    return archive


def review(seasons):
    """Suggest stable IDs, leaving ambiguous rows blank for Wade."""
    PRIVATE.mkdir(exist_ok=True)
    dest=PRIVATE/'owners.csv'
    previous={}
    if dest.exists():
        with dest.open(newline='') as f:
            previous={r['team_key']:r for r in csv.DictReader(f)}
    by_id=defaultdict(list)
    for s in seasons:
        for k,t in s['teams'].items():
            by_id[t['id']].append((s['year'],k,t))
    labels=defaultdict(set)
    for identity,items in by_id.items():
        for _,_,t in items:
            labels[t['manager'].casefold()].add(identity)
    rows=[]
    for identity,items in by_id.items():
        label=max(items,key=lambda row:row[0])[2]['manager']
        ambiguous=(len(set(y for y,_,_ in items))!=len(items)
                   or any(identity==k or len(labels[t['manager'].casefold()])>1
                          or t['manager'].lower() in ('unknown','--','private','hidden')
                          or '@' in t['manager'] for _,k,t in items))
        for y,k,t in items:
            old=previous.get(k,{})
            rows.append([y,k,t['name'],t['manager'],old.get('manager_id','' if ambiguous else 'm'+identity),
                         old.get('display_name','' if ambiguous else label)])
    with dest.open('w',newline='') as f:
        out=csv.writer(f)
        out.writerow(['season','team_key','team','yahoo_label','manager_id','display_name'])
        out.writerows(sorted(rows))
    print('Review private/owners.csv. Unresolved teams:',sum(not r[-2] or not r[-1] for r in rows))


def load():
    seasons=json.loads((PRIVATE/'archive.json').read_text())
    with (PRIVATE/'owners.csv').open(newline='') as f:
        owners={r['team_key']:r for r in csv.DictReader(f)}
    for s in seasons:
        for k,t in s['teams'].items():
            row=owners[k]
            t['manager']=row['display_name'].strip()
            t['id']=row['manager_id'].strip()
            if not t['manager'] or not t['id']:
                raise ValueError(f"Confirm the manager for {s['year']} {t['name']} in private/owners.csv")
    return seasons


SCHEMA="""
CREATE TABLE seasons(season INTEGER PRIMARY KEY, league TEXT, finished INTEGER);
CREATE TABLE managers(manager_id TEXT PRIMARY KEY, manager TEXT);
CREATE TABLE teams(team_id TEXT PRIMARY KEY, season INTEGER REFERENCES seasons,
 manager_id TEXT REFERENCES managers, team TEXT, finish INTEGER, playoffs INTEGER,
 UNIQUE(season,manager_id));
CREATE TABLE trades(trade_id TEXT, season INTEGER REFERENCES seasons, date TEXT, status TEXT, giving_team TEXT REFERENCES teams, receiving_team TEXT REFERENCES teams, player TEXT, player_label TEXT);
CREATE TABLE trade_coverage(season INTEGER PRIMARY KEY REFERENCES seasons, coverage TEXT);
CREATE TABLE standings(team_id TEXT PRIMARY KEY REFERENCES teams, wins INTEGER, losses INTEGER, ties INTEGER, pf REAL, pa REAL, moves INTEGER, alias_status TEXT);
CREATE VIEW record_standings AS SELECT teams.*,standings.wins,standings.losses,standings.ties,standings.pf,standings.pa,standings.moves FROM teams JOIN standings USING(team_id) WHERE season<>2005;
CREATE VIEW aliases AS SELECT season,team_id,team,manager_id,manager,alias_status FROM standings JOIN teams USING(team_id) JOIN managers USING(manager_id);
CREATE TABLE games(game_id TEXT PRIMARY KEY, season INTEGER REFERENCES seasons, week INTEGER,
 phase TEXT, team_a TEXT REFERENCES teams, team_b TEXT REFERENCES teams,
 score_a REAL, score_b REAL, winner TEXT REFERENCES teams);
CREATE VIEW results AS
 SELECT game_id, season, week, phase, team_a team_id, team_b opponent_id,
 score_a pf,score_b pa,CASE WHEN winner IS NULL THEN 'T' WHEN winner=team_a THEN 'W' ELSE 'L' END result FROM games
 UNION ALL SELECT game_id,season,week,phase,team_b,team_a,score_b,score_a,
 CASE WHEN winner IS NULL THEN 'T' WHEN winner=team_b THEN 'W' ELSE 'L' END FROM games;
CREATE VIEW season_records AS
 WITH postseason AS (
 SELECT team_id,sum(result='W') w,sum(result='L') l,sum(result='T') t
 FROM results WHERE phase='Playoffs' GROUP BY team_id)
 SELECT season,team_id,manager_id,wins regular_wins,losses regular_losses,ties regular_ties,
 coalesce(w,0) playoff_wins,coalesce(l,0) playoff_losses,coalesce(t,0) playoff_ties,
 wins+coalesce(w,0) wins,losses+coalesce(l,0) losses,ties+coalesce(t,0) ties
 FROM record_standings LEFT JOIN postseason USING(team_id);
CREATE VIEW rivals AS
 SELECT t.manager_id, o.manager_id opponent, r.phase, count(*) games, sum(result='W') wins,
 sum(result='L') losses,sum(result='T') ties,round(sum(pf),2) pf,round(sum(pa),2) pa
 FROM results r JOIN teams t USING(team_id) JOIN teams o ON o.team_id=r.opponent_id
 GROUP BY t.manager_id,o.manager_id,r.phase;
CREATE TABLE titles_only(season INTEGER PRIMARY KEY, manager_id TEXT REFERENCES managers, source TEXT);
CREATE VIEW champions AS SELECT season,manager_id,'Yahoo final standings' source FROM teams WHERE finish=1
 UNION ALL SELECT season,manager_id,source FROM titles_only;
CREATE VIEW careers AS
 WITH service AS (
 SELECT manager_id, count(*) seasons, sum(playoffs) playoff_trips,
 round(1.0*sum(playoffs)/count(*),6) playoff_rate,
 sum(CASE WHEN finish=2 THEN 1 ELSE 0 END) second_places,
 sum(CASE WHEN finish=3 THEN 1 ELSE 0 END) third_places,
 sum(CASE WHEN finish > field_size-4 THEN 1 ELSE 0 END) toilet_bowl_finishes
 FROM teams JOIN (SELECT season,count(*) field_size FROM teams GROUP BY season) USING(season)
 GROUP BY manager_id),
 records AS (
 SELECT manager_id, count(*) record_seasons, sum(wins) wins, sum(losses) losses,
 sum(ties) ties, round(sum(pf),2) pf, round(sum(pa),2) pa,
 round((sum(wins)+0.5*sum(ties))/nullif(sum(wins+losses+ties),0),6) win_rate
 FROM record_standings GROUP BY manager_id)
 SELECT manager_id, manager, seasons, playoff_trips, playoff_rate,
 (SELECT count(*) FROM champions c WHERE c.manager_id=m.manager_id) titles,
 second_places, third_places, coalesce(record_seasons,0) record_seasons,
 wins, losses, ties, win_rate, pf, pa, toilet_bowl_finishes
 FROM managers m JOIN service USING(manager_id) LEFT JOIN records USING(manager_id);
"""


def compile_data(archive,demo):
    tables={k:[] for k in ['seasons','managers','teams','games']}
    people={}
    warnings=[]
    if archive[0].get("history"):
        tables["standings"]=[]
        tables["trades"]=[]
        tables["trade_coverage"]=[]
    for s in sorted(archive,key=lambda a:a['year']):
        year=s['year']
        tables['seasons'].append([year,s['name'],int(s['done'])])
        ids={}
        entries=s['teams']
        if s['done'] and sorted(t['rank'] for t in entries.values())!=list(range(1,len(entries)+1)):
            raise ValueError(f'Check final ranks for {year}')
        for k,t in entries.items():
            person=t['manager']
            raw=person if demo else t['id']
            mid='M'+hashlib.sha256(('league-v1:'+raw).encode()).hexdigest()[:12]
            tid=ids[k]=str(year)+'-'+mid
            if people.setdefault(mid,person)!=person or list(people.values()).count(person)>1:
                raise ValueError(f'Check duplicate label or inconsistent manager ID for {person}')
            tables['teams'].append([tid,year,mid,t['name'],t['rank'],int(t['playoff'])])
            if s.get('history'):
                tables['standings'].append([tid,*t['record'],t['pf'],t['pa'],t['moves'],t['alias_status']])
        tx=s.get('transactions',{})
        if tx:
            tables['trade_coverage'].append([year,tx['coverage']])
            for trade in tx.get('trades',[]):
                sides=trade['sides']
                if len(sides)!=2: raise ValueError('Expected two trade sides')
                for i,side in enumerate(sides):
                    receiving=ids[f"{year}-{side['team']}"]
                    giving=ids[f"{year}-{sides[1-i]['team']}"]
                    for player in side['players']:
                        tables['trades'].append([trade['id'],year,trade['date'],trade['status'],giving,receiving,player['name'],player['label']])
        played=set()
        totals=defaultdict(lambda:[0,0,0])
        for w,phase,a,b,x,y,winner in s['games']:
            if a==b or (w,a) in played or (w,b) in played:
                raise ValueError(f'Check repeated team in {year} week {w}')
            played.update([(w,a),(w,b)])
            if winner is None or winner=='':
                winner=a if x>y else b if y>x else None
            if winner not in (None,a,b):
                raise ValueError('Unknown winner')
            if phase=='Regular':
                for team in [a,b]:
                    totals[team][2 if winner is None else int(team!=winner)]+=1
            gid=f'{year}-{w:02}-'+min(ids[a],ids[b]).split('-')[1]
            tables['games'].append([gid,year,w,phase,ids[a],ids[b],x,y,ids.get(winner)])
        for k,t in entries.items():
            if t.get('record') and (not s.get('history') or sum(totals[k])==sum(t['record'])) and totals[k]!=t['record']:
                warnings.append(f"{year} {t['name']}: regular W/L/T {totals[k]} vs Yahoo {t['record']}")
        if s['done'] and not any(t['playoff'] for t in entries.values()):
            warnings.append(f'{year}: playoff participation unavailable')
    tables['managers']=list(people.items())
    if archive[0].get('titles_only'):
        by_name={name:key for key,name in people.items()}
        tables['titles_only']=[[year,by_name[name],source] for year,name,source in archive[0]['titles_only']]
    years=[s[0] for s in tables['seasons']]
    for y in range(min(years),max(years)):
        if y not in years and y not in {t[0] for t in tables.get("titles_only",[])}: warnings.append(f'{y}: missing season')
    return tables,warnings


def build(archive,demo,out):
    out.mkdir(exist_ok=True)
    tables,warnings=compile_data(archive,demo)
    con=sqlite3.connect(':memory:')
    con.execute('PRAGMA foreign_keys=ON')
    con.executescript(SCHEMA)
    for name,rows in tables.items():
        n=len(con.execute('SELECT * FROM '+name).description)
        con.executemany('INSERT INTO '+name+' VALUES ('+','.join('?'*n)+')',rows)
    con.commit()
    meta=dict(schema_version=2,sample=demo,source='Fictional fixtures' if demo else 'Yahoo Fantasy football, authorized account',
              built_utc=datetime.now(timezone.utc).isoformat(),warnings=warnings,
              counts={k:len(v) for k,v in tables.items()})
    if all(s.get('team_only') for s in archive):
        meta.update(team_only=True,source=archive[0]['source'])
    if archive[0].get('history'):
        meta.update(history=True,excluded_record_seasons=[2005],schema_version=8,source='Yahoo Fantasy · league standings, schedules and brackets · Dec 15, 2026')
        meta['coverage']=[dict(season=s['year'],expected_regular=sum(sum(t['record']) for t in s['teams'].values())//2,regular=sum(g[1]=='Regular' for g in s['games']),playoffs=sum(g[1]=='Playoffs' for g in s['games']),consolation=sum(g[1]=='Consolation' for g in s['games'])) for s in archive if s['year']!=2005]
        files_coverage=io.StringIO()
        writer=csv.DictWriter(files_coverage,fieldnames=list(meta['coverage'][0]))
        writer.writeheader()
        writer.writerows(meta['coverage'])
    db=out/'league.sqlite'
    temp=out/'next.sqlite'
    if temp.exists(): temp.unlink()
    con.execute('VACUUM INTO ?', (str(temp),))
    temp.replace(db)
    data={'meta':meta}
    files={'GUIDE.md':(ROOT/'GUIDE.md').read_bytes(),'league.sqlite':db.read_bytes(),'schema.sql':SCHEMA.encode()}
    db.unlink()
    if meta.get('history'): files['coverage.csv']=files_coverage.getvalue().encode()
    for name in [*tables,'results','rivals','aliases','champions','record_standings'] + (['careers','season_records'] if meta.get('history') else []):
        cur=con.execute('SELECT * FROM '+name)
        keys=[c[0] for c in cur.description]
        buf=io.StringIO()
        wr=csv.writer(buf)
        wr.writerow(keys)
        rows=cur.fetchall()
        wr.writerows(rows)
        files[name+'.csv']=buf.getvalue().encode()
        if name in tables or name in ('champions','aliases','careers'):
            data[name]=[dict(zip(keys,r)) for r in rows]
    con.close()
    payload=json.dumps(data,ensure_ascii=False,allow_nan=False)
    files['league.json']=payload.encode()
    meta['sha256']={k:hashlib.sha256(v).hexdigest() for k,v in files.items()}
    files['manifest.json']=json.dumps(meta,indent=2).encode()
    with zipfile.ZipFile(out/'league-data.zip','w',zipfile.ZIP_DEFLATED) as z:
        for name,content in files.items(): z.writestr(name,content)
    html=(ROOT/'app.html').read_text().replace('/*HISTORY_UI*/',(ROOT/'history-ui.js').read_text()).replace('/*DATA*/',payload.replace('<',r'\u003c'))
    (out/'index.html').write_text(html)
    print(out,meta['counts'],warnings)


if __name__=='__main__':
    demo='--demo' in sys.argv
    build(sample() if demo else load(),demo,ROOT/('demo' if demo else 'public'))
