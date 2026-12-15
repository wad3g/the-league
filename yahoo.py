import json, os, time, argparse, secrets, subprocess
from login import auth, credentials, ACCESS, CALLBACK, listener
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError, URLError
import xml.etree.ElementTree as ET
from hashlib import sha256
os.chdir(Path(__file__).parent)
os.umask(0o077)
private=Path('private')
private.mkdir(exist_ok=True)
names=['The League','League Ramrod','The Juicy Classic','Where da killaz hang','Hypnotized Minds']

def api_error(err):
    # Classify the response without printing Yahoo IDs, headers or error documents.
    path=err.geturl() or ''
    stage='league discovery' if '/users;' in path else 'scoreboard' if '/scoreboard' in path else 'standings'
    status=f'Fantasy API returned HTTP {err.code} during {stage}. '
    if err.code!=403:
        return status+'Check account access and try again.'
    body=err.read(16384).decode('utf-8','replace').casefold()
    if 'application is not authorized' in body:
        return status+'Yahoo denied this app. Check the existing Client ID at https://sports.yahoo.com/developer/access/ and confirm provisioning with Yahoo if already approved.'
    if 'account_not_authorized' in body or 'not allowed to view' in body or 'user is not authorized' in body:
        return status+'Yahoo denied this account. Verify the signed-in account and league membership.'
    return status+'Yahoo sign-in succeeded. '+ACCESS

def api(path,cache=False):
    file=private/(sha256(path.encode()).hexdigest()+'.xml')
    if not cache or not file.exists():
        for i in range(5):
            time.sleep(.35)
            try:
                data=urlopen(Request('https://fantasysports.yahooapis.com/fantasy/v2/'+path,headers={'Authorization':'Bearer '+token}),timeout=40).read()
                ET.fromstring(data)
                file.write_bytes(data)
                break
            except HTTPError as e:
                if e.code not in (429,500,502,503,504) or i==4: raise
                time.sleep(3*2**i)
    root=ET.parse(file).getroot()
    for node in root.iter(): node.tag=node.tag.split('}')[-1]
    return root
def selected(year,name,kind):
    normal=' '.join(name.casefold().replace('™','').split())
    allowed=['the league',f'the league {year}'] if year>=2008 else [n.casefold() for n in names[1:]]
    return kind=='head' and normal in allowed
def collect():
    games=api('users;use_login=1/games;game_codes=nfl/leagues')
    seasons=[]
    seen=set()
    for l in games.findall('.//league'):
        year=int(l.findtext('season'))
        name=l.findtext('name')
        if not selected(year,name,l.findtext('scoring_type')): continue
        if year in seen: raise ValueError(f'Confirm duplicate league for {year}')
        seen.add(year)
        print(year,name,flush=True)
        path='league/'+l.findtext('league_key')
        done=l.findtext('is_finished')=='1'
        teams={}
        for t in api(path+'/standings',done).findall('.//standings/teams/team'):
            key=t.findtext('team_key')
            managers=t.findall('managers/manager')
            guid=managers[0].findtext('guid') if len(managers)==1 else None
            uid=sha256(guid.encode()).hexdigest()[:16] if guid and guid.lower() not in ('--','hidden','private','0') else key
            teams[key]=dict(id=uid,name=t.findtext('name'),manager=t.findtext('managers/manager/nickname') or 'Unknown',rank=int(t.findtext('team_standings/rank')) if done else None,playoff=t.findtext('clinched_playoffs')=='1')
            record=[t.findtext('team_standings/outcome_totals/'+stat) for stat in ('wins','losses','ties')]
            if all(v not in (None,'') for v in record): teams[key]['record']=list(map(int,record))
        if not teams: raise ValueError('Missing standings')
        rows=[]
        for w in range(int(l.findtext('start_week')),min(int(l.findtext('end_week')),int(l.findtext('current_week')))+1):
            board=api(path+'/scoreboard;week='+str(w),done)
            for m in board.findall('.//matchup'):
                if m.findtext('status')!='postevent': continue
                pair=m.findall('teams/team')
                if len(pair)!=2: continue
                a,b=[t.findtext('team_key') for t in pair]
                x,y=[float(t.findtext('team_points/total')) for t in pair]
                phase='Consolation' if m.findtext('is_consolation')=='1' else 'Playoffs' if m.findtext('is_playoffs')=='1' else 'Regular'
                if phase=='Playoffs': teams[a]['playoff']=teams[b]['playoff']=True
                rows.append([w,phase,a,b,x,y,m.findtext('winner_team_key')])
        if done and not rows: raise ValueError(f'Missing games for {year}')
        seasons.append(dict(year=year,name=name,teams=teams,games=rows,done=done))
        (private/f'{year}.json').write_text(json.dumps(seasons[-1]))
    if not seasons: raise ValueError('No matching H2H football leagues returned')
    return seasons
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true',help='Validate credentials locally only')
    parser.add_argument('--oob',action='store_true',help='Use the Yahoo out-of-band code flow if supported')
    parser.add_argument('--check-callback',action='store_true',help='Verify the local HTTPS server without contacting Yahoo')
    args=parser.parse_args()
    try:
        if args.check_callback:
            with listener(secrets.token_urlsafe(32)):
                print('Local check passed. Closing test listener. Normal login starts it again.')
            raise SystemExit(0)
        if args.check:
            credentials()
            print('Both credential fields parsed. Redirect:', CALLBACK, 'No network request made.')
            raise SystemExit(0)
        token=auth(args.oob)
        seasons=collect()
    except subprocess.CalledProcessError as err:
        raise SystemExit(f'Local setup failed in {err.cmd[0]}. Check certificate and Keychain permissions.')
    except HTTPError as err:
        raise SystemExit(api_error(err))
    except (ValueError, URLError, OSError) as err:
        raise SystemExit(str(err))
    from build import review
    (private/'archive.json').write_text(json.dumps(seasons))
    review(seasons)
    print('Exported',len(seasons),'seasons. After review run python3 build.py')
