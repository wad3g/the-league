"""Reproduce the 2026 regular season from Yahoo's visible standings and schedules."""
import json
import os
from decimal import Decimal
from build import PRIVATE, review


def snapshot(folder=PRIVATE):
    teams, expected, totals = {}, {}, {}
    for line in (folder/'2026-standings.txt').read_text().splitlines():
        key, place, team, record, pf, pa = line.split('|')
        if key in teams or int(place.strip('*')) != len(teams)+1:
            raise ValueError('Check standings order and team keys')
        teams[key] = dict(id='snapshot-2026-'+key, name=team, manager=team,
                          rank=None, playoff=place.startswith('*'), record=list(map(int,record.split('-'))))
        expected[key] = [*teams[key]['record'],Decimal(pf)*100,Decimal(pa)*100]
        totals[key] = [0]*5
    games = []
    for week,line in enumerate((folder/'2026-scores.txt').read_text().splitlines(),1):
        played = set()
        values = line.split()
        for index in range(0,len(values),4):
            a,b,x,y = values[index:index+4]
            if a==b or played.intersection([a,b]):
                raise ValueError(f'Duplicate team in week {week}')
            played.update((a,b))
            x,y = int(x),int(y)
            for team,f,against in [(a,x,y),(b,y,x)]:
                totals[team][2 if f==against else int(f<against)] += 1
                totals[team][3] += f
                totals[team][4] += against
            games.append([week,'Regular',a,b,x/100,y/100,a if x>y else b if y>x else None])
        if played!=teams.keys():
            raise ValueError(f'Incomplete week {week}')
    if len(teams)!=14 or len(games)!=98 or sum(t['playoff'] for t in teams.values())!=6:
        raise ValueError('Check 2026 schedule coverage and playoff qualifiers')
    for key,tally in totals.items():
        if tally!=expected[key]:
            raise ValueError(f'{key} calculated {tally} vs Yahoo {expected[key]}')
    return [dict(year=2026,name='THE League™ 2026',teams=teams,games=games,done=False,
                 source='Yahoo Fantasy standings and team schedules · Dec 15, 2026',team_only=True)]


if __name__=='__main__':
    os.umask(0o077)
    seasons=snapshot()
    archive=PRIVATE/'archive.json'
    if archive.exists() and json.loads(archive.read_text())!=seasons:
        raise SystemExit('A different archive exists. Preserve it before restoring this snapshot.')
    archive.write_text(json.dumps(seasons))
    review(seasons)
    print('Verified 98 games and 14 records including PF and PA.')
