"""Import a saved, trade-filtered Yahoo transaction page into the private archive."""
import argparse, hashlib, html, json, re
from pathlib import Path
import history

H=history.H
TAG=re.compile(r'<[^>]+>')
def clean(s): return ' '.join(html.unescape(TAG.sub(' ',s)).split())
def parse(path,year):
    source=path.read_text(errors='replace')
    if not re.search(r'Navitem\s+Selected[^>]*><a[^>]+transactionsfilter=trade',source):
        raise ValueError('Expected a saved page with the Trades filter selected')
    m=re.search(r'<table[^>]*Tst-transaction-table[^>]*>(.*?)</table>',source,re.S)
    if not m: raise ValueError('Trade table missing; do not treat as zero trades')
    rows=re.findall(r'<tr\b[^>]*>(.*?)</tr>',m.group(1),re.S)
    if len(rows)%2: raise ValueError('Incomplete transaction pair')
    standings=json.loads((H/'standings.txt').read_text())[str(year)]
    league_id=standings['url'].rstrip('/').split('/')[-1]
    entries={r[0] for r in standings['rows']}
    trades=[]
    for i in range(0,len(rows),2):
        sides=[]
        for row in rows[i:i+2]:
            status='vetoed' if 'Vetoed Trade to' in row else 'completed' if 'Traded to' in row else None
            team=re.search(r'href="https?://football\.fantasysports\.yahoo\.com/(?:'+str(year)+r'/)?f1/'+re.escape(league_id)+r'/(\d+)"',row)
            date=re.search(r'<span class="[^"]*F-timestamp[^"]*">(.*?)</span>',row,re.S)
            players=re.findall(r'<p\b[^>]*>\s*<a[^>]+sports\.yahoo\.com/nfl/(?:players|teams)/[^>]*>(.*?)</a>\s*<span class="[^"]*F-position[^"]*">(.*?)</span>',row,re.S)
            if not status or not team or team.group(1) not in entries or not date or not players: raise ValueError(f'Unrecognized trade row {i+1}; review source')
            teamkey=team.group(1)
            sides.append(dict(team=teamkey,status=status,date=clean(date.group(1)),players=[dict(name=clean(a),label=clean(b)) for a,b in players]))
        if sides[0]['date']!=sides[1]['date'] or sides[0]['status']!=sides[1]['status'] or sides[0]['team']==sides[1]['team']:
            raise ValueError(f'Conflicting trade pair {i//2+1}')
        tradeid=str(year)+'-'+hashlib.sha256(json.dumps(sides,sort_keys=True).encode()).hexdigest()[:16]
        trades.append(dict(id=tradeid,date=sides[0]['date'],status=sides[0]['status'],sides=sides))
    return trades

def main():
    p=argparse.ArgumentParser();p.add_argument('year',type=int);p.add_argument('html',type=Path,nargs='+');args=p.parse_args()
    trades=[]
    for path in args.html: trades.extend(parse(path,args.year))
    unique={trade['id']:trade for trade in trades}
    if len(unique)!=len(trades): raise ValueError('Duplicate trade across pages; review captures')
    target=H/'transactions.json';data=json.loads(target.read_text()) if target.exists() else {}
    data[str(args.year)]={'trades':trades,'coverage':'captured pages; completeness unverified'}
    for value in data.values(): value.pop('avatars',None)
    target.write_text(json.dumps(data,ensure_ascii=False));print(f'{args.year}: {len(trades)} trades; completeness unverified')
if __name__=='__main__': main()
