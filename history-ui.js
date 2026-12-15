// Official standings drive every season metric, independently of game-log coverage.
const signed=(v,n=2)=>(v>0?'+':'')+v.toFixed(n);
const mean=xs=>xs.length?sum(xs,x=>x)/xs.length:null;
const sd=xs=>{const m=mean(xs);return Math.sqrt(mean(xs.map(x=>(x-m)**2)))};
const clean=s=>s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
const eraLabel=x=>x==null?'—':x.toFixed(3)+'×';
const seasonRows={},formats={};
if(historic)for(const y of years){
 const ts=db.teams.filter(t=>t.season===y);
 const rows=ts.map(t=>({...t,...totalsFor([t],true),moves:official[t.team_id].moves}));
 const avg=sum(rows,r=>r.pf)/sum(rows,r=>r.n),spots=ts.filter(t=>t.playoffs).length;
 const seeds=rows.slice().sort((a,b)=>b.rate-a.rate||b.pf-a.pf);
 const title=results.find(r=>r.y===y&&r.phase==='Playoffs'&&r.t.finish===1&&r.o.finish===2);
 formats[y]={avg,spots,size:ts.length,played:rows[0].n,parity:sd(rows.map(r=>r.rate)),spread:sd(rows.map(r=>r.w)),title,done:ts.every(t=>t.finish!=null)};
 seasonRows[y]=rows.map(r=>{
  const expected=r.n/(1+(r.pa/r.pf)**2.37);
  return {...r,seed:seeds.indexOf(r)+1,pRank:1+rows.filter(v=>v.pf>r.pf).length,era:r.avg/avg,
   diff:(r.pf-r.pa)/r.n,expected,luck:r.w+r.t/2-expected}
 })
}
const recordRows=years.filter(y=>y!==2005).flatMap(y=>seasonRows[y]||[]);
function roundOf(r){
 if(r.phase!=='Playoffs')return r.phase;
 const a=Math.min(r.t.finish,r.o.finish),b=Math.max(r.t.finish,r.o.finish);
 if(a===1&&b===2)return 'Championship';
 if(a===3&&b===4)return '3rd place';
 if(a===5&&b===6)return '5th place';
 return r.w===formats[r.y].played+1&&formats[r.y].spots>4?'Quarterfinal':'Semifinal'
}
const inTitlePath=r=>r.phase==='Playoffs'&&!roundOf(r).includes('place');
function profileStats(id){
 const c=career(id,results,db.teams),rows=c.ts.map(t=>seasonRows[t.season].find(r=>r.manager_id===id));
 const eligible=rows.filter(t=>t.season!==2005),finals=rows.filter(t=>t.finish!=null);
 const games=results.filter(r=>r.id===id),post=games.filter(inTitlePath);
 const moves=eligible.filter(t=>t.moves!=null);
 let run=0,best=0,prev,poGap=0,titleGap=0;
 for(const t of rows){
  run=t.playoffs?(prev===t.season-1?run+1:1):0;best=Math.max(best,run);
  poGap=t.playoffs?0:poGap+1;
  if(t.finish!=null)titleGap=t.finish===1?0:titleGap+1;
  prev=t.season
 }
 const berths=sum(rows,t=>t.playoffs),s=totalsFor(c.ts);
 const tripDelta=berths-sum(rows,t=>formats[t.season].spots/formats[t.season].size);
 const titleDelta=c.titles-sum(rows,t=>1/formats[t.season].size);
 const rating=s.n?0.4*titleDelta+0.3*tripDelta+0.3*(s.rate-.5):null;
 return {...c,...s,rows,eligible,berths,tripDelta,titleDelta,rating,bestRun:best,currentRun:prev===years[0]?run:0,poGap,titleGap,
  podium:sum(c.pod,n=>n),appearances:finals.filter(t=>t.finish<=2).length,
  lastPlaces:finals.filter(t=>t.finish===formats[t.season].size).length,
  avgFinish:mean(finals.map(t=>t.finish)),era:mean(eligible.map(t=>t.era)),diff:s.n?(s.pf-s.pa)/s.n:null,
  postseason:stat(post),titleGames:stat(post.filter(r=>roundOf(r)==='Championship')),
  moveAvg:mean(moves.map(t=>t.moves)),moveMax:high(moves,t=>t.moves),luck:sum(eligible,t=>t.luck),
  playoffRate:berths/c.nSeasons}
}
const profiles=historic?ids.map(profileStats):[];
const ratingNote='<details><summary>How the comparisons work</summary><p>1.000× is league-average scoring. Each season’s points per game are divided by that season’s league average, then averaged across eligible years. A playoff berth above expectation compares trips with the sum of playoff spots divided by teams in each year played. Expected titles use one divided by league size.</p><p>Rating = 40% × titles above expected + 30% × playoff trips above expected + 30% × (win rate − 0.500). The 2003 title has no accompanying season. Expected wins use games ÷ (1 + (points against ÷ points for) raised to 2.37). Luck is wins above that estimate. Seeds use regular-season win percentage, then points scored.</p></details>';
function archiveHome(){
 const active=years[0],lo=years.at(-1);
 $('main').innerHTML=title('H2H fantasy football   /   '+lo+' – '+active,'The League Record Book',years.length+' seasons · '+db.teams.length+' team entries · '+(sum(profiles,c=>c.n)/2).toLocaleString('en-US')+' regular games across '+cov.length+' eligible seasons. 2005 counts for service, playoff appearances and finishes only.')+
 '<div class="line"><h2>All-time standings</h2><a href="#champs">Champions by season ↗</a></div>'+
 '<div id="boardModes" role="group" aria-label="Standings columns">'+['Overview','Finishes','Scoring'].map((name,i)=>'<button id="mode'+i+'" aria-pressed="'+(i===0)+'">'+name+'</button>').join('')+'</div>'+
 '<div class="filters boardFilters">'+select('sort','Sort records',[['titles','Championships'],['w','Wins'],['rate','Win percentage'],['berths','Playoff trips'],['playoffRate','Playoff rate'],['tripDelta','Trips above expected'],['titleDelta','Titles above expected'],['appearances','Finals'],['podium','Podiums'],['avg','Points per game'],['era','Scoring index'],['diff','Margin per game'],['pf','Points scored'],['nSeasons','Seasons'],['lastPlaces','Last places'],['rating','Rating'],['luck','Wins above estimate']],'titles')+
 select('minYears','Minimum seasons',[['1','All tenures'],['3','3+ seasons'],['5','5+ seasons']],'1')+'<input type="search" id="query" placeholder="Find manager or alias" aria-label="Find manager or alias"></div>'+
 '<p>Open a team for its history. Shaded names have fewer than three seasons. '+(!formats[active].done?active+' is in progress. Clinched berths count.':'')+'</p><div id="board"></div>'+ratingNote+covered();
 const fields={
  nSeasons:['Years',c=>c.nSeasons],titles:['1st',c=>'<span class="winner">'+c.titles+'</span>'],
  second:['2nd',c=>c.pod[1]],third:['3rd',c=>c.pod[2]],berths:['Playoffs',c=>c.berths+'/'+c.nSeasons],
  playoffRate:['PO %',c=>pct(c.berths,c.nSeasons)],w:['W–L–T',c=>c.record],rate:['Win %',c=>c.pct],
  appearances:['Finals',c=>c.appearances],podium:['Podiums',c=>c.podium],avgFinish:['Avg finish',c=>c.avgFinish?.toFixed(1)??'—'],
  lastPlaces:['Last',c=>c.lastPlaces],bestRun:['PO streak',c=>c.bestRun],tripDelta:['PO ±',c=>signed(c.tripDelta)],
  titleDelta:['Titles ±',c=>signed(c.titleDelta)],rating:['Rating',c=>c.n?signed(c.rating):'—'],
  n:['Games',c=>c.n||'—'],avg:['PF/game',c=>c.n?fmt(c.avg):'—'],era:['Era index',c=>eraLabel(c.era)],
  diff:['±/game',c=>c.n?signed(c.diff):'—'],luck:['Luck',c=>c.n?signed(c.luck):'—'],
  paAvg:['PA/game',c=>c.n?fmt(c.pa/c.n):'—'],pf:['For',c=>c.n?fmt(c.pf):'—'],pa:['Against',c=>c.n?fmt(c.pa):'—']
 };
 const views=[['nSeasons','titles','second','third','berths','playoffRate','w','rate'],
  ['appearances','podium','avgFinish','lastPlaces','bestRun','tripDelta','titleDelta','rating'],
  ['n','avg','era','diff','luck','paAvg','pf','pa']];
 let mode=0;
 function update(){
  views.forEach((v,i)=>$('mode'+i).setAttribute?.('aria-pressed',String(i===mode)));
  const q=clean($('query').value),k=$('sort').value||'titles';
  const matches=profiles.filter(c=>c.nSeasons>=Number($('minYears').value||1)&&c.ts.some(t=>clean(people[c.id]+' '+t.team).includes(q))).sort((a,b)=>(b[k]??-Infinity)-(a[k]??-Infinity)||b.w-a.w||b.pf-a.pf);
  const fieldsShown=views[mode];
  const head='<thead><tr><th scope="col">Team</th>'+fieldsShown.map(f=>'<th scope="col"'+(f===k?' aria-sort="descending"':'')+'>'+fields[f][0]+'</th>').join('')+'</tr></thead>';
  const rows=matches.map(c=>'<tr><td><span class="'+(c.nSeasons<3?'brief':'')+'">'+link(c.id)+' ↗<small>'+yearRanges(c.ts.map(t=>t.season))+'</small></span></td>'+
    fieldsShown.map(f=>'<td data-label="'+fields[f][0]+'" class="col-'+f+'">'+fields[f][1](c)+'</td>').join('')+'</tr>').join('');
  $('board').innerHTML=matches.length?'<table class="boardTable view'+mode+'">'+head+'<tbody>'+rows+'</tbody></table>':'<p>No teams match these filters.</p>';
  const board=$('board');
  board.onclick=e=>{if(e.target.closest('a'))return;const target=e.target.closest('tbody tr')?.querySelector('a');if(target)location.hash=target.hash}
 }
 views.forEach((v,i)=>$('mode'+i).onclick=()=>{mode=i;update()});
 $('sort').onchange=()=>{mode=Math.max(0,views.findIndex(v=>v.includes($('sort').value)));update()};
 $('minYears').onchange=$('query').oninput=update;update()
}
function champs(){
 const wins=record=>record.find(t=>t.finish===1);
 const complete=years.filter(y=>formats[y].done);
 const first=complete.filter(y=>wins(seasonRows[y]).seed===1).length;
 $('main').innerHTML=title('Champions · '+Math.min(...db.champions.map(t=>t.season))+' – '+years[0],'Champions by season',new Set(db.champions.map(t=>t.manager_id)).size+' different champions · The top seed won '+first+' of '+complete.length+' completed Yahoo seasons. Seeds use win percentage, then points for.')+
 table('Year|Champion|Runner-up|Third place|Final score|Margin|Seed|Regular|Teams|Games each|Berths|League',[...years,...db.titles_only.map(t=>t.season)].sort((a,b)=>b-a).map(y=>{
 const extra=db.titles_only.find(t=>t.season===y);if(extra)return [y,link(extra.manager_id)+'<small>Owner-confirmed title</small>',...Array(10).fill('—')];
 const f=formats[y],e=seasonRows[y],champ=wins(e),g=f.title;
 return [seasonLink(y),...[1,2,3].map(n=>{const t=e.find(t=>t.finish===n);return t?link(t.manager_id)+'<small>'+esc(t.team)+'</small>':'In progress'}),g?fmt(g.pf)+' – '+fmt(g.pa):'—',g?fmt(g.pf-g.pa):'—',champ?'#'+champ.seed:'—',champ?.record??'—',f.size,f.played,f.spots,esc(db.seasons.find(s=>s.season===y).league)]
 }))+'<p>2003 has a title only. 2005 includes the original standings and finishes. Championship scores are available for 2004 and completed seasons from 2006 onward.</p>'
}
function finishChart(c){
 const first=c.rows[0].season,last=c.rows.at(-1).season;
 let cols='';
 for(let y=first;y<=last;y++){
  const r=c.rows.find(t=>t.season===y),place=r?.finish;
  const desc=!r?'Did not play':place?'Finished #'+place:'In progress';
  cols+='<a class="finishCol" href="#season/'+y+'" aria-label="'+y+' · '+desc+'" title="'+y+' · '+desc+'">'+
   '<b class="'+(place===1?'champdot':r?.playoffs?'podot':'')+'" style="top:'+(place?((place-1)*7+4):128)+'px">'+(place??(r?'…':'–'))+'</b><small>’'+String(y).slice(-2)+'</small></a>'
 }
 return '<div class="panel finishPanel"><div class="line"><h2>Finish by season</h2><small>Gold · title &nbsp; Green · playoffs &nbsp; – absent &nbsp; … open</small></div><div class="finishChart">'+cols+'</div></div>'
}
function aliasTimeline(c){
 const names=new Map();
 for(const t of c.ts.slice().reverse()){
  if(!names.has(t.team))names.set(t.team,[]);
  names.get(t.team).push(t.season)
 }
 return '<section class="aliasBlock"><div class="line"><h2>Team names &amp; aliases</h2><small>'+names.size+' distinct '+(names.size===1?'name':'names')+' · '+c.nSeasons+' seasons</small></div><div class="aliasList">'+
 [...names].map(([name,ys])=>'<a href="#season/'+ys[0]+'"><strong>'+esc(name)+'</strong><small>'+yearRanges(ys)+'</small></a>').join('')+'</div></section>'
}
function historyRecord(id){
 const c=profiles.find(p=>p.id===id),yearsActive=c.ts.map(t=>t.season),recent=c.ts.at(-1);
 const titles=db.champions.filter(t=>t.manager_id===id).sort((a,b)=>a.season-b.season);
 const best=(f,show)=>{const t=high(c.eligible,f);return t?show(t)+' · '+seasonLink(t.season):'—'};
 const fact=(k,v)=>'<div class="fact"><span>'+k+'</span><strong>'+v+'</strong></div>';
 const ranks=(k,v)=>'<section class="panel"><h2>'+k+'</h2>'+v.map(x=>fact(...x)).join('')+'</section>';
 const roster=activeIds.has(id);
 const recentAlias=clean(recent.team)!==clean(people[id])?' · '+esc(recent.team):'';
 $('main').innerHTML='<div class="line"><a href="#home">← All-time standings</a>'+(roster?'<a href="#compare/'+id+'">Top rivalries ↗</a>':'')+'</div>'+
 '<section class="teamBanner"><div class="eyebrow">'+(roster?'Current team':'Former team')+recentAlias+'</div><h1>'+esc(people[id])+'</h1><div>'+c.nSeasons+' season'+(c.nSeasons===1?'':'s')+' · '+yearRanges(yearsActive)+'</div><div class="titleYears">'+(titles.length?titles.map(t=>t.season===2003?'<span>★ 2003 · title only</span>':'<a href="#season/'+t.season+'">★ '+t.season+'</a>').join(''):'No championships')+'</div></section>'+
 cards([['Regular W–L–T',c.record,c.n?c.pct+' wins':'No eligible games'],['1st / 2nd / 3rd',c.pod.join(' / '),c.podium+' podiums'],['Playoff trips',c.berths+' / '+c.nSeasons,pct(c.berths,c.nSeasons)+' of seasons'],['Points per game',c.n?fmt(c.avg):'—',c.n?eraLabel(c.era)+' league average':'No eligible games']])+
 aliasTimeline(c)+finishChart(c)+'<div class="profile-grid">'+
 ranks('Playoff history',[['Finals appearances',c.appearances],['Title games played',c.titleGames.n?c.titleGames.record:'—'],['Title-path W–L–T',c.postseason.n?c.postseason.record:'—'],['Best / current playoff run',c.bestRun+' / '+c.currentRun],['Seasons since playoffs',c.berths?c.poGap:'Never qualified'],['Seasons since title',titles.length?c.titleGap:'No title'],['Playoff trips vs. expected',signed(c.tripDelta)],['Titles vs. expected',signed(c.titleDelta)]])+
 ranks('Regular season',[['Best win rate',best(t=>t.rate,t=>t.pct)],['Worst win rate',best(t=>-t.rate,t=>t.pct)],['Best scoring index',best(t=>t.era,t=>eraLabel(t.era))],['Worst scoring index',best(t=>-t.era,t=>eraLabel(t.era))],['PF / PA',c.n?fmt(c.pf)+' / '+fmt(c.pa):'—'],['Margin per game',c.n?signed(c.diff):'—'],['Wins vs. estimate',c.n?signed(c.luck):'—'],['Rating',c.n?signed(c.rating):'—']])+
 ranks('Finishes & activity',[['Average finish',c.avgFinish?.toFixed(1)??'—'],['Last places',c.lastPlaces],['Most moves',c.moveMax?c.moveMax.moves+' · '+seasonLink(c.moveMax.season):'—'],['Average moves',c.moveAvg?.toFixed(1)??'—'],['Regular games',c.n],['Record seasons',c.eligible.length],['Scoring index',eraLabel(c.era)],['Playoff rate',pct(c.berths,c.nSeasons)]])+'</div>'+
 '<p>Title-path games exclude placement rounds. Finals count first and second places in Yahoo standings. Droughts count seasons played, with completed seasons only for titles. The 2003 title adds no games. 2005 counts for service, playoff trips and finishes only.</p>'+ratingNote+
 '<h2>Team history</h2>'+table('Season|Team that year|Finish|Seed|Playoffs|Regular|PF|PA|PF / game|Era index|± / game|PF rank|Exp. wins|Luck|Moves',c.rows.slice().reverse().map(r=>[seasonLink(r.season),esc(r.team),r.finish??'In progress','#'+r.seed,r.playoffs?'Yes':'No',r.record,fmt(r.pf),fmt(r.pa),fmt(r.avg),...(r.season===2005?Array(5).fill('—'):[eraLabel(r.era),signed(r.diff),'#'+r.pRank,r.expected.toFixed(1),signed(r.luck)]),r.moves??'—']))+
 '<h2>Opponent records</h2>'+teamCoverage(id)+phaseSelect('All games')+'<div id="rivals"></div><h2>Game log</h2><div id="log"></div>';
 function update(){
  const phase=$('phase').value||phases[0],g=filterPhase(results.filter(r=>r.id===id),phase);
  $('rivals').innerHTML=table('Opponent|Games|W–L–T|Win %|Points for|Against|Margin',rivalryRows(id,phase).map(r=>[roster||activeIds.has(r.opp)?'<a href="#compare/'+id+'/'+r.opp+'">'+esc(people[r.opp])+' ↗</a>':link(r.opp),r.n,r.record,r.pct,fmt(r.pf),fmt(r.pa),fmt(r.pf-r.pa)]));
  $('log').innerHTML=log(g)
 }
 $('phase').onchange=update;update()
}
function seasonBook(){
 const eligible=recordRows,final=eligible.filter(t=>t.finish!=null);
 const picks=[
 ['Most wins',eligible,t=>t.w,t=>t.w+' wins'],
 ['Best win percentage',eligible,t=>t.rate,t=>t.pct],
 ['Lowest win percentage',eligible,t=>-t.rate,t=>t.pct],
 ['Highest scoring average',eligible,t=>t.avg,t=>fmt(t.avg)],
 ['Lowest scoring average',eligible,t=>-t.avg,t=>fmt(t.avg)],
 ['Best relative scoring',eligible,t=>t.era,t=>eraLabel(t.era)],
 ['Lowest relative scoring',eligible,t=>-t.era,t=>eraLabel(t.era)],
 ['Best margin per game',eligible,t=>t.diff,t=>signed(t.diff)],
 ['Worst margin per game',eligible,t=>-t.diff,t=>signed(t.diff)],
 ['Lowest win % by a champion',final.filter(t=>t.finish===1),t=>-t.rate,t=>t.pct],
 ['Best win % without a title',final.filter(t=>t.finish>1),t=>t.rate,t=>t.pct],
 ['Highest scoring non-qualifier',eligible.filter(t=>!t.playoffs),t=>t.pf,t=>fmt(t.pf)],
 ['Most moves',eligible.filter(t=>t.moves!=null),t=>t.moves,t=>t.moves],
 ['Most wins above estimate',eligible,t=>t.luck,t=>signed(t.luck)],
 ['Most wins below estimate',eligible,t=>-t.luck,t=>signed(t.luck)]
 ];
 return '<h2>Season records</h2><p>Official regular seasons excluding 2005. Era index compares scoring to that season’s league average.</p>'+
 table('Record|Mark|Team|Season|W–L–T|PF / game|Era index',picks.flatMap(([label,pool,metric,show])=>{
 const max=Math.max(...pool.map(metric));
 return pool.filter(t=>metric(t)===max).map(t=>[label,show(t),link(t.manager_id),seasonLink(t.season),t.record,fmt(t.avg),eraLabel(t.era)])
 })) + ratingNote
}
function archiveSeason(y){
 const f=formats[y],rows=seasonRows[y],champ=rows.find(t=>t.finish===1),s=db.seasons.find(s=>s.season===y);
 const selected=results.filter(r=>r.y===y),unique=selected.filter((r,i)=>i%2===0);
 const regular=unique.filter(r=>r.phase==='Regular'),bracket=unique.filter(r=>r.phase==='Playoffs'),con=unique.filter(r=>r.phase==='Consolation');
 const coverage=cov.find(c=>c.season===y);
 const board=(label,g)=>g.length?'<h2>'+label+'</h2>'+table('Round|Week|Team|Score|Opponent|Winner',g.map(r=>[roundOf(r),r.w,link(r.id,r.t.team),fmt(r.pf)+' – '+fmt(r.pa),link(r.opp,r.o.team),r.r==='T'?'Tie':link(r.r==='W'?r.id:r.opp)])):'';
 const info=y===2005?'Original standings only. Excluded from statistical records.':f.done?'Final standings':'In progress · Regular standings and playoff berths';
 $('main').innerHTML=title(s.league,y+' season',info+' · '+f.size+' teams · '+f.played+' games each · '+f.spots+' playoff spots')+
 select('year','Season',years.map(v=>[v,v]),y)+
 (champ?'<section class="teamBanner"><div class="eyebrow">'+y+' champion · Seed #'+champ.seed+'</div><h2>'+link(champ.manager_id,champ.team)+'</h2>'+(f.title?fmt(f.title.pf)+' – '+fmt(f.title.pa)+' vs. '+link(f.title.opp):'Final score unavailable')+'</section>':'')+
 cards([['League PF / game',fmt(f.avg),'Regular season'],['Most points',fmt(high(rows,t=>t.pf).pf),link(high(rows,t=>t.pf).manager_id)],['Fewest points',fmt(high(rows,t=>-t.pf).pf),link(high(rows,t=>-t.pf).manager_id)],['Win spread',fmt(f.spread),'Standard deviation']])+
 table('Team|Manager|Finish|Seed|Playoffs|W–L–T|PF|PA|Moves|PF rank|Era index|Exp. wins|Wins vs. exp.',rows.map(t=>[link(t.manager_id,t.team),link(t.manager_id),t.finish??'—','#'+t.seed,t.playoffs?'Yes':'No',t.record,fmt(t.pf),fmt(t.pa),t.moves??'—','#'+t.pRank,...(y===2005?['—','—','—']:[eraLabel(t.era),fmt(t.expected),signed(t.luck)])]))+
 board('Championship bracket',bracket)+board('Consolation bracket · recorded games',con)+
 (coverage?'<h2>Weekly scores</h2><p>'+regular.length+' of '+coverage.expected_regular+' regular games. '+(con.length?'Consolation results may be incomplete.':'')+'</p>'+select('week','Week',[['all','All regular weeks'],...[...new Set(regular.map(r=>r.w))].map(w=>[w,'Week '+w])],'all')+'<div id="weeks"></div>':'')+
 (coverage&&coverage.regular===coverage.expected_regular?'<h2>Longest streaks · '+y+' regular season</h2>'+table('Team|Win streak|Losing streak',rows.map(t=>({id:t.manager_id,...stat(selected.filter(r=>r.phase==='Regular'&&r.id===t.manager_id))})).sort(by(r=>r.best)).map(r=>[link(r.id),r.best,r.worst])):'');
 $('year').onchange=()=>location.hash='season/'+$('year').value;
 if(coverage){const update=()=>{$('weeks').innerHTML=log(regular.filter(r=>!$('week').value||$('week').value==='all'||r.w===+$('week').value),true)};$('week').onchange=update;update()}
}
function trends(){
 const ys=years.slice().reverse(),decades=[...new Set(ys.map(y=>Math.floor(y/10)*10))];
 const eras=[[2003,2010],[2011,2018],[2019,Math.max(...db.champions.map(t=>t.season))]];
 const points=ys.filter(y=>y!==2005).map(y=>({y,x:40+(y-ys[0])*820/(ys.length-1),v:formats[y].avg}));
 const bottom=Math.floor(Math.min(...points.map(p=>p.v))/5)*5,top=Math.ceil(Math.max(...points.map(p=>p.v))/5)*5;
 const py=v=>193-(v-bottom)*158/(top-bottom);
 const plot='<div class="panel"><h2>League scoring · points per team per game</h2><div class="plot"><svg viewBox="0 0 905 240" role="img" aria-label="League scoring by year. The exact values are in the table below.">'+
 Array.from({length:1+(top-bottom)/5},(_,i)=>bottom+5*i).map(v=>'<path d="M35 '+py(v)+'H880" stroke="#dce7dd"/><text x="0" y="'+(py(v)+5)+'">'+v+'</text>').join('')+
 '<polyline fill="none" stroke="#147256" stroke-width="3" points="'+points.filter(p=>p.y>2005).map(p=>p.x+','+py(p.v)).join(' ')+'"/>'+
 points.map(({y,x,v})=>'<a href="#season/'+y+'"><circle r="5" cx="'+x+'" cy="'+py(v)+'" fill="#105942"><title>'+y+' · '+fmt(v)+'</title></circle>'+(y%2===0?'<text text-anchor="middle" x="'+x+'" y="222">'+y+'</text>':'')+'</a>').join('')+'</svg></div></div>';
 $('main').innerHTML=title('League history','League trends','Season scoring excludes 2005. Smaller win-rate spreads indicate a more evenly matched league.')+plot+
 '<h2>Format and parity</h2>'+table('Year|Teams|Games each|Playoff spots|League PF / game|Win % spread|Regular games logged',years.map(y=>{
 const f=formats[y],cv=cov.find(x=>x.season===y);
 return [seasonLink(y),f.size,f.played,f.spots,cv?fmt(f.avg):'—',cv?(100*f.parity).toFixed(1)+' pp':'—',cv?cv.regular+' / '+cv.expected_regular:'Excluded']
 }))+'<p>Spread is the population standard deviation of team win rates, in percentage points.</p>'+
 '<div class="profile-grid"><div><h2>Championships by era</h2>'+table('Manager|'+eras.map(([a,b])=>a+'–'+b).join('|'),profiles.filter(c=>c.titles).sort(by(c=>c.titles)).map(c=>[link(c.id),...eras.map(([a,b])=>db.champions.filter(t=>t.manager_id===c.id&&t.season>=a&&t.season<=b).length)]))+'</div>'+
 '<div><h2>Playoff participation</h2>'+table('Years|Distinct qualifiers|Participants',decades.map(d=>{const ts=db.teams.filter(t=>t.season>=d&&t.season<d+10);return [Math.max(d,ys[0])+'–'+Math.min(d+9,years[0]),new Set(ts.filter(t=>t.playoffs).map(t=>t.manager_id)).size,new Set(ts.map(t=>t.manager_id)).size]}))+'</div></div>'
}
