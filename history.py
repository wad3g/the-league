"""Build the 2004+ history from saved Yahoo standings and confirmed team aliases."""
import csv, json, os, re, shutil, tempfile, unicodedata
from pathlib import Path
from decimal import Decimal
import build, snapshot
P=build.PRIVATE
H=P/'history'
def norm(value):
    return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',value.casefold()))
# Display name changes must preserve published manager links and export keys.
stable_ids={'Gangsters':'wade','Supafly':'jonah','Team Ramrod':'robert','DROCK':'derek'}

def owner(year,team,personal):
    if team==personal:return 'Gangsters'
    n=norm(team)
    groups={
    'Outkast Allstarz':['outkastallstarz','theallstarz','cumminformccaffrey','chasindicks'],
    'Ky':['hippiekillers','sluts'],
    'Beers':['beers','cumnmybucket','cumbuckets8d'],
    'Yean Hurrd':['grabdemankles','berrybbcnmybutt','haventyouhurrd','yeanphukinhurrd','yeanhurrd','yeanhurrdhoe','yeanhurrdmeat','yeanhurrdonem'],
    'BROe Montana':['gimmedemmayn','suckontheezpleez','broemontana'],
    'C-Town Gangstas':['ctowngangstas','cumtownasspound'],
    'Justin Case':['offthebench','justincaseyouwantthed'],
    'TrillBill':['indestructable','demgulas','trillbill','buttdrillbill','stillbuttdrillbill','littlewillybilly'],
    'Free W’s':['morqueassnilkas','nilkaassmorques','morqueasschampions','stillmorquin','morquingws','ws','mustmorquews','nilkasdebutthurt','markingws','markingbuttholes','freews'],
    'DA TRUF':['datruf'],'Mizzou Crou':['mizzoucrou'],'The Don':['thedon'],
    'THA GREEK':['thagreek','theboytoyoftroy','headbusters','heahbustas'],'DROCK':['drock'],'Supafly':['thedankbuds','thenachos'],'G-Unit':['gunit','shootingstars'],'Team Ramrod':['dainevitable','teamramrod'],
    '18TIDE':['teabaggers','roaches','dakillaz','dacookies']+[str(i)+'tide' for i in range(13,19)]}
    return next((k for k,names in groups.items() if n in names),team)

def parse_bracket(block,phase,entries):
    if not block:return []
    byname={norm(t['name']):k for k,t in entries.items()}
    lines=[s.strip() for s in block.splitlines() if s.strip()]
    games=[]
    week=None
    for i,s in enumerate(lines):
        m=re.match(r'Week (\d+):',s)
        if m:week=int(m[1])
        if not week or not re.fullmatch(r'(Quarterfinal|Semifinal|Final|\d+\w+ Place Game)',s):continue
        if lines[i+3]=='Bye':continue
        a,b=[byname[norm(lines[j])] for j in [i+2,i+5]]
        x,z=[float(lines[j]) for j in [i+3,i+6]]
        better=a if entries[a]['rank']<entries[b]['rank'] else b
        win=a if x>z else b if x<z else better
        if win!=better:raise ValueError((week,s,win,better))
        games.append([week,phase,a,b,x,z,win])
    return games

def regular(year,events,entries):
    # Mirror pairs across team schedules and validate every available complete record.
    unique={}
    weeks=set()
    for w,a,b,x,z in events:
        if a>b:a,b,x,z=b,a,z,x
        key=(w,year+'-'+str(a),year+'-'+str(b))
        if key not in unique:
            for team in key[1:]:
                if team not in entries or not 1<=w<=sum(entries[team]['record']) or (w,team) in weeks:
                    raise ValueError(f'Invalid or duplicate regular matchup for {team} in week {w}')
                weeks.add((w,team))
        if unique.setdefault(key,(x,z))!=(x,z):
            raise ValueError(f'Conflicting scores in {year}, week {w}, teams {a} and {b}')
    games=[[w,'Regular',a,b,x,z,a if x>z else b if z>x else None] for (w,a,b),(x,z) in unique.items()]
    for k,t in entries.items():
        g=[r for r in games if k in r[2:4]]
        if len(g)<sum(t['record']):continue
        def total(idx):return round(sum(r[idx if r[2]==k else 9-idx] for r in g),2)
        assert total(4)==t['pf'] and total(5)==t['pa'],(year,k,total(4),total(5),t)
        assert [sum(r[6]==k for r in g),sum(r[6] is not None and r[6]!=k for r in g),sum(r[6] is None for r in g)]==t['record'],(k,t)
    return games

def read_history():
    years=json.loads((H/'standings.txt').read_text())
    raw=json.loads((H/'games.txt').read_text() or '{}')
    overrides={}
    if (H/'aliases.csv').exists():
        with (H/'aliases.csv').open() as f:
            overrides={(r['season'],r['team']):r['manager'] for r in csv.DictReader(f)}
    transaction_path=H/'transactions.json'
    transactions=json.loads(transaction_path.read_text()) if transaction_path.exists() else {}
    archive=[]
    for y,r in sorted(years.items()):
        year=int(y)
        done=r.get('finish','ACTIVE').upper() not in ('ACTIVE','IN PROGRESS','')
        entries={}
        for i,row in enumerate(r['rows'],1):
            key,name,place,record,pf,pa=row[:6]
            assert int(place.lstrip('*'))==i
            label=overrides.get((y,name),owner(year,name,r['owner']))
            status='same team label'
            if name==r['owner'] or label in ('Outkast Allstarz','BROe Montana','18TIDE','Free W’s','Justin Case','DROCK','Team Ramrod','Supafly','G-Unit','Beers','Yean Hurrd','TrillBill'):
                status='owner confirmation' if norm(name)!=norm(label) else 'same team label'
            if label=='Ky' or name=='Cum-Town Ass Pound':status='Yahoo profile match'
            if norm(name) in ('drock','gunit','hippiekillers','headbusters','heahbustas','theboytoyoftroy','teamramrod','demgulas','dacookies','dakillaz','roaches'):status='owner confirmation'
            if (y,name) in overrides:status='owner confirmation'
            if '@' in label or not norm(label):raise ValueError('Expected a public manager name')
            entries[y+'-'+key]=dict(alias_status=status,id='history-'+stable_ids.get(label,norm(label)),name=name,manager=label,rank=i if done else None,playoff=place.startswith('*'),record=list(map(int,record.split('-'))),pf=float(pf.replace(',','')),pa=float(pa.replace(',','')),moves=int(row[-1]) if row[-1].isdigit() else None)
        assert len(set(t['id'] for t in entries.values()))==len(entries)
        assert sum(t['record'][0] - t['record'][1] for t in entries.values())==0
        assert round(sum(t['pf']-t['pa'] for t in entries.values()),2)==0
        games=[]
        if year==2026:
            snap=snapshot.snapshot()[0]
            for w,p,a,b,x,z,win in snap['games']:
                games.append([w,p,y+'-'+a,y+'-'+b,x,z,y+'-'+win if win else None])
        source={} if year==2005 else raw.get(y,{})
        for key,phase in [('br','Playoffs'),('con','Consolation')]:
            try:br=parse_bracket(source.get(key),phase,entries)
            except (KeyError,ValueError,IndexError) as exc:
                print('Review',year,key,exc)
                continue
            if any(entries[k]["playoff"] != (key=="br") for g in br for k in g[2:4]):continue
            games.extend(br)
        # Weekly Yahoo matchup panels can repeat playoff games under consolation.
        # Only accept reviewed matchups between non-qualifiers, with no overlap.
        for w,i,j,x,z in source.get('con_scores',[]):
            a,b=f'{y}-{i}',f'{y}-{j}'
            if (a==b or any(entries[k]['playoff'] or w<=sum(entries[k]['record']) for k in (a,b))
                    or any(g[0]==w and {a,b}.intersection(g[2:4]) for g in games)):
                raise ValueError(f'Invalid consolation game in {year}, week {w}')
            games.append([w,'Consolation',a,b,x,z,a if x>z else b if z>x else None])
        if source.get('games'):
            games.extend(regular(y,source['games'],entries))
        if year==2026: regular(y,[[g[0],int(g[2].split('-')[1]),int(g[3].split('-')[1]),g[4],g[5]] for g in games if g[1]=='Regular'],entries)
        tx=transactions.get(y,{})
        archive.append(dict(year=year,name=r['league'],teams=entries,games=games,done=done,history=True, transactions=tx))
    archive[0]['titles_only']=[[2003,'Outkast Allstarz','Owner confirmation']]
    from collections import Counter
    counts=Counter(t['id'] for s in archive for t in s['teams'].values())
    for s in archive:
        for t in s['teams'].values():
            if counts[t['id']]<=2 and t['alias_status']=='same team label':
                t['alias_status']='unconfirmed'
    return archive

if __name__=='__main__':
    os.umask(0o077)
    seasons=read_history()
    with tempfile.TemporaryDirectory(dir=P) as d:
        folder=Path(d)
        (folder/'archive.json').write_text(json.dumps(seasons))
        build.PRIVATE=folder
        build.review(seasons)
        build.build(build.load(),False,folder)
        for f in ['archive.json','owners.csv','league-data.zip','index.html']:
            (folder/f).replace((P if f in ('archive.json','owners.csv') else build.ROOT/'public')/f)
