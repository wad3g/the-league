// Use official regular totals and add verified playoff results for overall records.
const signed=(v,n=2)=>(v>0?'+':'')+v.toFixed(n);
const mean=xs=>xs.length?sum(xs,x=>x)/xs.length:null;
const sd=xs=>{const m=mean(xs);return Math.sqrt(mean(xs.map(x=>(x-m)**2)))};
const clean=s=>s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
const eraLabel=x=>x==null?'—':x.toFixed(3)+'×';
const seasonRows={},formats={};
function seasonOutcome(row){
 const post=stat(results.filter(g=>g.phase==='Playoffs'&&g.t.team_id===row.team_id));
 const w=row.w+post.w,l=row.l+post.l,t=row.t+post.t,n=w+l+t;
 return {w,l,t,n,rate:(w+t/2)/n,pct:pct(w+t/2,n),record:[w,l,t].join('–'),
  playoffs:post.n?post.record:row.playoffs?(row.season===2005?'Yes · excluded':row.finish==null?'Pending':'Unavailable'):'—'}
}
if(historic)for(const y of years){
 const ts=db.teams.filter(t=>t.season===y);
 const rows=ts.map(t=>({...t,...totalsFor([t],true),moves:official[t.team_id].moves}));
 const avg=sum(rows,r=>r.pf)/sum(rows,r=>r.n),spots=ts.filter(t=>t.playoffs).length;
 const seeds=rows.slice().sort((a,b)=>b.rate-a.rate||b.pf-a.pf);
 const title=results.find(r=>r.y===y&&r.phase==='Playoffs'&&r.t.finish===1&&r.o.finish===2);
 formats[y]={avg,spots,size:ts.length,played:rows[0].n,parity:sd(rows.map(r=>r.rate)),spread:sd(rows.map(r=>r.w)),title,done:ts.every(t=>t.finish!=null)};
 seasonRows[y]=rows.map(r=>{
  const expected=r.n/(1+(r.pa/r.pf)**2.37);
  return {...r,overall:seasonOutcome(r),seed:seeds.indexOf(r)+1,pRank:1+rows.filter(v=>v.pf>r.pf).length,era:r.avg/avg,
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
// Tied weekly leaders each receive credit; appearances are recorded team-weeks.
const weeklyHighs=new Map(), weeklyPlayed=new Map(), weeklySeason=new Map();
if(historic){
 const weeks=new Map();
 for(const r of results.filter(r=>r.phase==='Regular'&&r.y!==2005)){
  const key=r.y+'-'+r.w;if(!weeks.has(key))weeks.set(key,[]);weeks.get(key).push(r);
  weeklyPlayed.set(r.id,(weeklyPlayed.get(r.id)||0)+1)
 }
 for(const rows of weeks.values()){
  const top=Math.max(...rows.map(r=>r.pf));
  for(const r of rows.filter(r=>r.pf===top)){
   weeklyHighs.set(r.id,(weeklyHighs.get(r.id)||0)+1);
   const key=r.y+'-'+r.id;weeklySeason.set(key,(weeklySeason.get(key)||0)+1)
  }
 }
}
function topGameRecords(){
 const definitions=[['Highest single-week scores',r=>r.pf,-1,false],['Lowest single-week scores',r=>r.pf,1,false],
  ['Highest-scoring games',r=>Math.round((r.pf+r.pa)*100),-1,true],['Lowest-scoring games',r=>Math.round((r.pf+r.pa)*100),1,true],
  ['Biggest blowouts',r=>Math.round((r.pf-r.pa)*100),-1,true],['Closest games',r=>Math.round((r.pf-r.pa)*100),1,true]];
 return '<p>Regular-season and championship-bracket games only; 2005 and consolation are excluded. Scoring rules changed over time. Ties in weekly scores are included.</p>'+definitions.map(([name,metric,direction,unique],i)=>{
  const id='recordFilter'+i, target='recordTable'+i;
  return '<section><h2>'+name+'</h2>'+select(id,'Game type for '+name,[['all','Regular season + playoffs'],['Regular','Regular season'],['Playoffs','Playoffs']],'all')+'<div id="'+target+'"></div></section>'
 }).join('')
}
function updateTopGameRecords(i){
 const definitions=[r=>r.pf,r=>r.pf,r=>Math.round((r.pf+r.pa)*100),r=>Math.round((r.pf+r.pa)*100),r=>Math.round((r.pf-r.pa)*100),r=>Math.round((r.pf-r.pa)*100)];
 const phase=$('recordFilter'+i).value||'all', metric=definitions[i],direction=i%2?1:-1;
 let rows=results.filter(r=>r.y!==2005&&r.phase!=='Consolation'&&(phase==='all'||r.phase===phase));
 if(i>=2)rows=rows.filter(r=>r.r==='W'||(r.r==='T'&&r.t.team_id<r.o.team_id));
 if(i>=4)rows=rows.filter(r=>r.r==='W');
 rows.sort((a,b)=>direction*(metric(a)-metric(b))||a.y-b.y||a.w-b.w||people[a.id].localeCompare(people[b.id]));
 $('recordTable'+i).innerHTML=table('#|Manager / winner|Score|Opponent|Mark|Season / week|Game',rows.slice(0,10).map((r,n)=>[n+1,link(r.id),fmt(r.pf)+' – '+fmt(r.pa),link(r.opp),fmt(i<2?r.pf:metric(r)/100),when(r),roundOf(r)]));
}
const tradeRows=db.trades||[];
const tradeGroups=Object.values(tradeRows.reduce((groups,row)=>{(groups[row.trade_id]??=[]).push(row);return groups},{}));
const tradeDone=g=>g[0].status==='completed';
const tradeCoverage=db.trade_coverage||[];
const tradeYears=years.filter(y=>tradeCoverage.some(c=>c.season===y)).sort((a,b)=>a-b);
const tradeCounts=ids.map(id=>({id,n:tradeGroups.filter(g=>tradeDone(g)&&g.some(r=>teams[r.receiving_team].manager_id===id)).length})).filter(c=>c.n).sort((a,b)=>b.n-a.n||people[a.id].localeCompare(people[b.id]));
function tradePosition(label){
 const [team,pos]=String(label||'').split(' - ');
 return pos?esc(pos)+' · '+esc(team):esc(label||'')
}
function tradeTeam(teamId){
 const t=teams[teamId],name=people[t.manager_id];
 return link(t.manager_id)+(clean(t.team)!==clean(name)?'<small>'+esc(t.team)+'</small>':'')
}
function tradeSide(rows,teamId,heading){
 const got=rows.filter(r=>r.receiving_team===teamId);
 return '<div class="tradeSide"><div class="tradeTeam">'+heading+'</div><ul>'+
  got.map(r=>'<li><span>'+esc(r.player)+'</span><small>'+tradePosition(r.player_label)+'</small></li>').join('')+'</ul>'+impactBadge(rows[0].trade_id,teamId)+'</div>'
}
function tradeCard(rows,focus){
 const first=rows[0];
 let mine=first.receiving_team,theirs=first.giving_team;
 if(focus&&teams[theirs].manager_id===focus)[mine,theirs]=[theirs,mine];
 const vetoed=first.status!=='completed';
 const left=focus?'<span class="tradeLabel">Received</span>':tradeTeam(mine)+'<span class="tradeLabel">received</span>';
 const right=focus?'<span class="tradeLabel">Sent to</span> '+tradeTeam(theirs):tradeTeam(theirs)+'<span class="tradeLabel">received</span>';
 return '<article class="trade'+(vetoed?' vetoed':'')+'"><header><span>'+esc(first.date)+', '+first.season+'</span>'+(vetoed?'<span class="tradeVeto">Vetoed · not counted</span>':'<span>Completed</span>')+'</header>'+
  '<div class="tradeSides">'+tradeSide(rows,mine,left)+'<div class="tradeSwap" aria-hidden="true">⇄</div>'+tradeSide(rows,theirs,right)+'</div></article>'
}
function tradeYearHead(y,groups,back){
 const done=groups.filter(tradeDone).length,veto=groups.length-done;
 return '<div class="tradeYearHead"><h2>'+y+' trades</h2><span>'+done+' completed'+(veto?' · '+veto+' vetoed':'')+'</span>'+(back?'<a href="#trades">↑ All years</a>':'')+'</div>'
}
function tradesBook(jump){
 const all=tradeGroups,done=all.filter(tradeDone);
 const missing=years.filter(y=>!tradeYears.includes(y));
 const chips=tradeYears.slice().reverse().map(y=>{const n=all.filter(g=>g[0].season===y&&tradeDone(g)).length;return '<a href="#trades/'+y+'"'+(String(y)===jump?' class="on" aria-current="true"':'')+'><strong>'+y+'</strong><small>'+n+'</small></a>'}).join('');
 $('main').innerHTML='<div class="crumbs" role="navigation" aria-label="Breadcrumb"><a href="#home">League history</a><span aria-hidden="true">›</span><span aria-current="page">Trades</span>'+(jump?'<span aria-hidden="true">›</span><a href="#trades/'+jump+'">'+esc(jump)+'</a>':'')+'</div>'+
 title('League history','Trades by season','Imported Yahoo trade captures. Vetoed trades are labeled and excluded from counts.')+
 cards([['Completed trades',done.length,'Across '+tradeYears.length+' imported seasons'],['Vetoed',all.length-done.length,'Shown, not counted'],['Busiest season',(()=>{const b=high(tradeYears.map(y=>({y,n:done.filter(g=>g[0].season===y).length})),r=>r.n);return b?'<a href="#trades/'+b.y+'">'+b.y+'</a>':'—'})(),'Most completed trades']])+
 '<div class="yearJump" role="navigation" aria-label="Jump to season"><span>Jump to</span>'+chips+'</div>'+
 '<p class="tradeNote">Not imported yet: '+yearRanges(missing)+'. A missing season is unavailable, not trade-free. Player NFL team and position labels are what Yahoo shows today and may differ from that season. Each manager’s trade count and history is on their profile.</p>'+
 tradeImpactSection()+
 tradeYears.slice().reverse().map(y=>{
  const groups=all.filter(g=>g[0].season===y),cv=tradeCoverage.find(c=>c.season===y);
  return '<section class="tradeYear" id="trades-'+y+'">'+tradeYearHead(y,groups,true)+'<p class="tradeNote">'+(!cv?'Not imported':/unverified/.test(cv.coverage)?'Captured from Yahoo · not yet checked for completeness':esc(cv.coverage))+'</p>'+groups.map(g=>tradeCard(g)).join('')+'</section>'
 }).join('');
 if(jump)requestAnimationFrame(()=>$('trades-'+jump)?.scrollIntoView?.());
}
function managerTrades(id){
 const groups=tradeGroups.filter(g=>g.some(r=>teams[r.receiving_team].manager_id===id));
 const completed=groups.filter(tradeDone);
 const partners={};for(const g of completed){const r=g.find(row=>teams[row.receiving_team].manager_id===id);const p=teams[r.giving_team].manager_id;partners[p]=(partners[p]||0)+1}
 const top=Object.keys(partners).sort((a,b)=>partners[b]-partners[a]||people[a].localeCompare(people[b]))[0];
 const played=db.teams.filter(t=>t.manager_id===id&&tradeYears.includes(t.season)).length;
 const rank=tradeCounts.findIndex(c=>c.id===id)+1;
 const fact=(k,v)=>'<div class="fact"><span>'+k+'</span><strong>'+v+'</strong></div>';
 const seasons=[...new Set(groups.map(g=>g[0].season))].sort((a,b)=>b-a);
 return '<section class="tradeProfile"><div class="line"><h2>Trades</h2><a href="#trades">All league trades ↗</a></div>'+
  '<div class="panel">'+
  fact('Completed trades',completed.length+(rank?' · #'+rank+' of '+tradeCounts.length+' managers':''))+
  fact('Trades per imported season',played?(completed.length/played).toFixed(1)+' · '+played+' season'+(played===1?'':'s'):'—')+
  fact('Vetoed',groups.length-completed.length)+
  fact('Most frequent partner',top?link(top)+' ('+partners[top]+')':'—')+
  '<p class="tradeNote">Counts cover imported seasons only ('+yearRanges(tradeYears)+').</p></div>'+
  (groups.length?seasons.map(y=>{const gs=groups.filter(g=>g[0].season===y);return '<div class="tradeYear">'+tradeYearHead(y,gs,false)+gs.map(g=>tradeCard(g,id)).join('')+'</div>'}).join(''):'<p>No trades imported for this manager.</p>')+
 '</section>'
}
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
  toiletYears:finals.filter(t=>t.finish>formats[t.season].size-4).map(t=>t.season),
  lastPlaces:finals.filter(t=>t.finish===formats[t.season].size).length,
  avgFinish:mean(finals.map(t=>t.finish)),era:mean(eligible.map(t=>t.era)),diff:s.n?(s.pf-s.pa)/s.n:null,
  postseason:stat(post),titleGames:stat(post.filter(r=>roundOf(r)==='Championship')),
  moveAvg:mean(moves.map(t=>t.moves)),txAvg:mean(rows.filter(t=>t.moves!=null).map(t=>t.moves)),txSeasons:rows.filter(t=>t.moves!=null).length,moveMax:high(moves,t=>t.moves),luck:sum(eligible,t=>t.luck),
  playoffRate:berths/c.nSeasons}
}
const profiles=historic?ids.map(profileStats):[];
const ratingNote='<details><summary>How the comparisons work</summary><p>1.000× is league-average scoring. Each season’s points per game are divided by that season’s league average, then averaged across eligible years. A playoff berth above expectation compares trips with the sum of playoff spots divided by teams in each year played. Expected titles use one divided by league size.</p><p>Rating = 40% × titles above expected + 30% × playoff trips above expected + 30% × (win rate − 0.500). The 2003 title has no accompanying season. Expected wins use games ÷ (1 + (points against ÷ points for) raised to 2.37). Luck is wins above that estimate. Seeds use regular-season win percentage, then points scored.</p></details>';
let boardObserver,boardCleanup;
function archiveHome(){
 const active=years[0],lo=years.at(-1);
 $('main').innerHTML=title('H2H fantasy football   /   '+lo+' – '+active,'The League Record Book',years.length+' seasons · '+db.teams.length+' team entries · '+(sum(profiles,c=>c.n)/2).toLocaleString('en-US')+' regular games across '+cov.length+' eligible seasons. 2005 counts for service, playoff appearances and finishes only.')+
 '<div class="line"><h2>All-time standings</h2><a href="#champs">Champions by season ↗</a></div>';
 const fields={
  team:['Team',c=>'<span class="'+(c.nSeasons<3?'brief':'')+'">'+link(c.id)+' ↗<small>'+yearRanges(c.ts.map(t=>t.season))+'</small></span>',c=>people[c.id]],
  nSeasons:['Years',c=>c.nSeasons],titles:['1st',c=>'<span class="winner">'+c.titles+'</span>'],
  second:['2nd',c=>c.pod[1],c=>c.pod[1]],third:['3rd',c=>c.pod[2],c=>c.pod[2]],
  appearances:['Finals',c=>c.appearances],podium:['Podiums',c=>c.podium],
  berths:['Playoffs',c=>c.berths+'/'+c.nSeasons],playoffRate:['PO %',c=>pct(c.berths,c.nSeasons)],
  w:['W–L–T',c=>c.record],rate:['Win %',c=>c.pct],
  weeklyHigh:['Weekly highs',c=>(weeklyHighs.get(c.id)||0)+' · '+pct(weeklyHighs.get(c.id)||0,weeklyPlayed.get(c.id)||0),c=>weeklyHighs.get(c.id)||0],
  pf:['For',c=>c.n?fmt(c.pf):'—'],pa:['Against',c=>c.n?fmt(c.pa):'—'],
  avg:['PF/game',c=>c.n?fmt(c.avg):'—'],paAvg:['PA/game',c=>c.n?fmt(c.pa/c.n):'—',c=>c.pa/c.n],
  diff:['±/game',c=>c.n?signed(c.diff):'—'],
  avgFinish:['Avg finish',c=>c.avgFinish?.toFixed(1)??'—'],lastPlaces:['Last',c=>c.lastPlaces],
  bestRun:['PO streak',c=>c.bestRun],tripDelta:['PO ±',c=>signed(c.tripDelta)],
  titleDelta:['Titles ±',c=>signed(c.titleDelta)],rating:['Rating',c=>c.n?signed(c.rating):'—'],
  n:['Games',c=>c.n||'—']
 };
 const keys=Object.keys(fields),defaults=keys.slice(0,keys.indexOf('avgFinish'));
 const visible=new Set(defaults);
 const labels={titles:'Championships',w:'Wins',berths:'Playoff trips',playoffRate:'Playoff rate',rate:'Win percentage',pf:'Points for',pa:'Points against'};
 let key='team',direction=1;
 const mobile=window.matchMedia?.('(max-width:740px)');
 const shortKeys=['team','titles','second','third','podium','w'];
 const fieldName=f=>labels[f]||fields[f][0];
 const sortOptions=()=> (mobile?.matches?shortKeys:keys).map(f=>[f,fieldName(f)]);
 const choices=keys.slice(1).map(f=>'<label><input type="checkbox" value="'+f+'" '+(visible.has(f)?'checked':'')+'>'+fieldName(f)+'</label>').join('');
 $('main').innerHTML+='<div class="filters boardFilters">'+
 select('minYears','Member filter',[['active','Active Members'],['1','All Tenures'],['former','Former Members'],['3','3+ seasons'],['5','5+ seasons']],'active')+
 '<input type="search" id="query" placeholder="Find team or alias" aria-label="Find team or alias">'+
 '<div class="sortControls">'+select('sort','Sort records',sortOptions(),key)+'<button id="direction" aria-label="Reverse sort order"></button></div>'+
 '<details id="columns"><summary>Columns</summary><div id="options">'+choices+'<button id="resetFields">Reset columns</button></div></details></div>'+
 '<p>Weekly highs show the count and percentage of regular-season weeks played; tied leaders each receive credit. Open a team for its history. W–L–T and points cover regular seasons. '+(!formats[active].done?active+' is in progress. Clinched berths count.':'')+'</p><div id="board"></div>'+ratingNote+covered();
 const board=$('board');
 function update(){
  const q=clean($('query').value),filter=$('minYears').value||'active';
  const matches=profiles.filter(c=>{
   const member=filter==='active'?activeIds.has(c.id):filter==='former'?!activeIds.has(c.id):c.nSeasons>=Number(filter);
   return member&&(clean(people[c.id]).includes(q)||c.ts.some(t=>clean(t.team).includes(q)))
  });
  const value=c=>!c.n&&['n','w','rate','pf','pa','avg','paAvg','diff','rating'].includes(key)?null:fields[key][2]?fields[key][2](c):c[key];
  matches.sort((a,b)=>{
   const x=value(a),y=value(b);
   if((x==null)!==(y==null))return x==null?1:-1;
   return direction*(key==='team'?x.localeCompare(y):x-y)||b.w-a.w||b.pf-a.pf||people[a.id].localeCompare(people[b.id])
  });
  $('direction').textContent=direction>0?'↑':'↓';
  $('sort').value=key;
  const shown=mobile?.matches?shortKeys:keys.filter(f=>visible.has(f));
  const head=shown.map(f=>'<th scope="col"'+(f===key?' aria-sort="'+(direction>0?'ascending':'descending')+'"':'')+'><button data-sort="'+f+'" title="'+fieldName(f)+'">'+fields[f][0]+(f===key?' '+$('direction').textContent:'')+'</button></th>').join('');
  const rows=matches.map(c=>'<tr>'+shown.map(f=>'<td data-label="'+fields[f][0]+'" class="col-'+f+'">'+fields[f][1](c)+'</td>').join('')+'</tr>').join('');
  board.innerHTML=matches.length?'<table class="boardTable"><thead><tr>'+head+'</tr></thead><tbody>'+rows+'</tbody></table>':'<p>No teams match these filters.</p>';
  boardObserver?.disconnect();
  const table=board.querySelector?.('table');
  if(table){
   const fit=()=>{table.classList.remove('compact');if(mobile?.matches||table.offsetWidth>board.clientWidth)table.classList.add('compact')};
   boardObserver=new ResizeObserver(fit);boardObserver.observe(board);fit()
  }
 }
 function sortBy(f){
  direction=key===f?-direction:['team','avgFinish'].includes(f)?1:-1;key=f;
  visible.add(f);
  const box=$('options').querySelector?.('input[value="'+f+'"]');if(box)box.checked=true;
  update()
 }
 board.onclick=e=>{
  const f=e.target.closest('[data-sort]')?.dataset.sort;
  if(f){sortBy(f);board.querySelector?.('[data-sort="'+f+'"]')?.focus({preventScroll:true});return}
  if(e.target.closest('a'))return;
  const target=e.target.closest('tbody tr')?.querySelector('a');if(target)location.hash=target.hash
 };
 $('options').onchange=e=>{
  const {value,checked}=e.target;
  if(checked)visible.add(value);else visible.delete(value);
  if(!visible.has(key)){key='team';direction=1}
  update()
 };
 $('resetFields').onclick=()=>{
  visible.clear();defaults.forEach(f=>visible.add(f));
  for(const box of $('options').querySelectorAll('input'))box.checked=visible.has(box.value);
  if(!visible.has(key)){key='team';direction=1}
  update()
 };
 $('sort').onchange=()=>sortBy($('sort').value);
 $('direction').onclick=()=>sortBy(key);
 if(mobile){
  const onResize=()=>{
   if(!(mobile.matches?shortKeys.includes(key):visible.has(key))){key='team';direction=1}
   $('sort').innerHTML=opts(sortOptions(),key);update()
  };
  mobile.addEventListener('change',onResize);
  boardCleanup=()=>mobile.removeEventListener('change',onResize)
 }
 $('minYears').onchange=$('query').oninput=update;update()
}
function champs(){
 const wins=record=>record.find(t=>t.finish===1);
 const complete=years.filter(y=>formats[y].done);
 const first=complete.filter(y=>wins(seasonRows[y]).seed===1).length;
 $('main').innerHTML=title('Champions · '+Math.min(...db.champions.map(t=>t.season))+' – '+years[0],'Champions by season',new Set(db.champions.map(t=>t.manager_id)).size+' different champions · The top seed won '+first+' of '+complete.length+' completed Yahoo seasons. Seeds use win percentage, then points for.')+
 table('Year|Champion|Runner-up|Third place|Final score|Margin|Seed|Overall|Regular|Teams|Reg games|Berths|League',[...years,...db.titles_only.map(t=>t.season)].sort((a,b)=>b-a).map(y=>{
 const extra=db.titles_only.find(t=>t.season===y);if(extra)return [y,link(extra.manager_id)+'<small>Owner-confirmed title</small>',...Array(11).fill('—')];
 const f=formats[y],e=seasonRows[y],champ=wins(e),g=f.title;
 return [seasonLink(y),...[1,2,3].map(n=>{const t=e.find(t=>t.finish===n);return t?link(t.manager_id)+'<small>'+esc(t.team)+'</small>':'In progress'}),g?fmt(g.pf)+' – '+fmt(g.pa):'—',g?fmt(g.pf-g.pa):'—',champ?'#'+champ.seed:'—',y===2005?'—':champ?.overall.record??'—',champ?.record??'—',f.size,f.played,f.spots,esc(db.seasons.find(s=>s.season===y).league)]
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
 cards([['Regular W–L–T',c.record,c.n?c.pct+' wins':'No eligible games'],['1st / 2nd / 3rd',c.pod.join(' / '),c.podium+' podiums'],['Playoff trips',c.berths+' / '+c.nSeasons,pct(c.berths,c.nSeasons)+' of seasons'],['Points per game',c.n?fmt(c.avg):'—',c.n?eraLabel(c.era)+' league average':'No eligible games'],['Transactions / season',c.txAvg!=null?c.txAvg.toFixed(1):'—',c.txSeasons?'Yahoo moves · '+c.txSeasons+' season'+(c.txSeasons===1?'':'s'):'No move counts']])+
 aliasTimeline(c)+finishChart(c)+careerArc(c)+(ratingFor(id)?luckScatter(id):'')+'<div class="profile-grid">'+
 ranks('Playoff history',[['Finals appearances',c.appearances],['Title games played',c.titleGames.n?c.titleGames.record:'—'],['Title-path W–L–T',c.postseason.n?c.postseason.record:'—'],['Best / current playoff run',c.bestRun+' / '+c.currentRun],['Seasons since playoffs',c.berths?c.poGap:'Never qualified'],['Seasons since title',titles.length?c.titleGap:'No title'],['Playoff trips vs. expected',signed(c.tripDelta)],['Titles vs. expected',signed(c.titleDelta)]])+
 ranks('Regular season',[['Best win rate',best(t=>t.rate,t=>t.pct)],['Worst win rate',best(t=>-t.rate,t=>t.pct)],['Best scoring index',best(t=>t.era,t=>eraLabel(t.era))],['Worst scoring index',best(t=>-t.era,t=>eraLabel(t.era))],['PF / PA',c.n?fmt(c.pf)+' / '+fmt(c.pa):'—'],['Margin per game',c.n?signed(c.diff):'—'],['Wins vs. estimate',c.n?signed(c.luck):'—'],['Rating',c.n?signed(c.rating):'—']])+
 ((rt=>rt?ranks('Ratings',[['Overall · Skill · Results',score(rt.overall)+' · '+score(rt.skill)+' · '+score(rt.results)],['Overall rank','#'+(ratingRows.indexOf(rt)+1)+' of '+ratingRows.length],['All-play win %',pct(rt.apWins,rt.games)],['Schedule luck',signed(rt.luck,1)+' wins · '+signed(rt.perSeason,2)+' / season'],['Close games (<5)',rt.close],['Boom / bust weeks',boomText(id)]]):'')(ratingFor(id)))+
 ranks('Finishes & activity',[['Average finish',c.avgFinish?.toFixed(1)??'—'],['Toilet Bowl finishes',c.toiletYears.length],['Bottom-four seasons',c.toiletYears.map(y=>seasonLink(y)).join(', ')||'—'],['Last places',c.lastPlaces],['Most moves',c.moveMax?c.moveMax.moves+' · '+seasonLink(c.moveMax.season):'—'],['Transactions per season',c.txAvg?.toFixed(1)??'—'],['Regular games',c.n],['Record seasons',c.eligible.length],['Scoring index',eraLabel(c.era)],['Playoff rate',pct(c.berths,c.nSeasons)]])+'</div>'+
 '<p>Title-path games exclude placement rounds. Finals count first and second places in Yahoo standings. Droughts count seasons played, with completed seasons only for titles. The 2003 title adds no games. 2005 counts for service, playoff trips and finishes only.</p>'+ratingNote+
 '<h2>Team history</h2>'+table('Season|Team that year|Finish|Seed|Overall|Regular|Playoffs|Reg PF|Reg PA|PF / game|Era index|± / game|PF rank|Exp. wins|Luck|Moves',c.rows.slice().reverse().map(r=>[seasonLink(r.season),esc(r.team),c.toiletYears.includes(r.season)?r.finish+' · Toilet Bowl':r.finish??'In progress','#'+r.seed,r.season===2005?'—':r.overall.record,r.record,r.overall.playoffs,fmt(r.pf),fmt(r.pa),fmt(r.avg),...(r.season===2005?Array(5).fill('—'):[eraLabel(r.era),signed(r.diff),'#'+r.pRank,r.expected.toFixed(1),signed(r.luck)]),r.moves??'—']))+
 managerTrades(id)+'<h2>Opponent records</h2>'+teamCoverage(id)+phaseSelect('All games')+'<div id="rivals"></div><h2>Game log</h2><div id="log"></div>';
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
 ['Most wins',eligible,t=>t.overall.w,t=>t.overall.w+' wins'],
 ['Most losses',eligible,t=>t.overall.l,t=>t.overall.l+' losses'],
 ['Best win percentage',eligible,t=>t.overall.rate,t=>t.overall.pct],
 ['Lowest win percentage',eligible,t=>-t.overall.rate,t=>t.overall.pct],
 ['Highest scoring average',eligible,t=>t.avg,t=>fmt(t.avg)],
 ['Lowest scoring average',eligible,t=>-t.avg,t=>fmt(t.avg)],
 ['Best relative scoring',eligible,t=>t.era,t=>eraLabel(t.era)],
 ['Lowest relative scoring',eligible,t=>-t.era,t=>eraLabel(t.era)],
 ['Best margin per game',eligible,t=>t.diff,t=>signed(t.diff)],
 ['Worst margin per game',eligible,t=>-t.diff,t=>signed(t.diff)],
 ['Lowest win % by a champion',final.filter(t=>t.finish===1),t=>-t.overall.rate,t=>t.overall.pct],
 ['Best win % without a title',final.filter(t=>t.finish>1),t=>t.overall.rate,t=>t.overall.pct],
 ['Highest scoring non-qualifier',eligible.filter(t=>!t.playoffs),t=>t.pf,t=>fmt(t.pf)],
 ['Most moves',eligible.filter(t=>t.moves!=null),t=>t.moves,t=>t.moves],
 ['Most wins above estimate',eligible,t=>t.luck,t=>signed(t.luck)]
 ];
 return '<h2>Season records</h2><p>Overall W–L–T and win percentage include championship-bracket games, including placement rounds. Consolation and 2005 are excluded. Scoring, margins and expected wins use the regular season.</p>'+
 table('Record|Mark|Team|Season|Overall|Regular|Playoffs|Reg PF / game|Era index',picks.flatMap(([label,pool,metric,show])=>{
 const max=Math.max(...pool.map(metric));
 return pool.filter(t=>metric(t)===max).map(t=>[label,show(t),link(t.manager_id),seasonLink(t.season),t.overall.record,t.record,t.overall.playoffs,fmt(t.avg),eraLabel(t.era)])
 })) + ratingNote
}
function archiveSeason(y){
 const f=formats[y],rows=seasonRows[y],champ=rows.find(t=>t.finish===1),s=db.seasons.find(s=>s.season===y);
 const selected=results.filter(r=>r.y===y),unique=selected.filter((r,i)=>i%2===0);
 const regular=unique.filter(r=>r.phase==='Regular'),bracket=unique.filter(r=>r.phase==='Playoffs'),con=unique.filter(r=>r.phase==='Consolation');
 const coverage=cov.find(c=>c.season===y);
 const board=(label,g)=>g.length?'<h2>'+label+'</h2>'+table('Round|Week|Team|Score|Opponent|Winner',g.map(r=>[roundOf(r),r.w,link(r.id,r.t.team),fmt(r.pf)+' – '+fmt(r.pa),link(r.opp,r.o.team),r.r==='T'?'Tie':link(r.r==='W'?r.id:r.opp)])):'';
 const info=y===2005?'Original standings only. Excluded from statistical records.':f.done?'Final standings':'In progress · Regular standings and playoff berths';
 $('main').innerHTML=title(s.league,y+' season',info+' · '+f.size+' teams · '+f.played+' regular games each · '+f.spots+' playoff spots')+
 select('year','Season',years.map(v=>[v,v]),y)+
 (champ?'<section class="teamBanner"><div class="eyebrow">'+y+' champion · Seed #'+champ.seed+'</div><h2>'+link(champ.manager_id,champ.team)+'</h2>'+(f.title?fmt(f.title.pf)+' – '+fmt(f.title.pa)+' vs. '+link(f.title.opp):'Final score unavailable')+'</section>':'')+
 cards([['League PF / game',fmt(f.avg),'Regular season'],['Most points',fmt(high(rows,t=>t.pf).pf),link(high(rows,t=>t.pf).manager_id)],['Fewest points',fmt(high(rows,t=>-t.pf).pf),link(high(rows,t=>-t.pf).manager_id)],['Win spread',fmt(f.spread),'Standard deviation']])+
 table('Team|Manager|Finish|Seed|Overall|Regular|Playoffs|Weekly highs|Reg PF|Reg PA|Moves|PF rank|Era index|Exp. wins|Wins vs. exp.',rows.map(t=>[link(t.manager_id,t.team),link(t.manager_id),t.finish>f.size-4?t.finish+' · Toilet Bowl':t.finish??'—','#'+t.seed,y===2005?'—':t.overall.record,t.record,t.overall.playoffs,y===2005?'—':(weeklySeason.get(y+'-'+t.manager_id)||0),fmt(t.pf),fmt(t.pa),t.moves??'—','#'+t.pRank,...(y===2005?['—','—','—']:[eraLabel(t.era),fmt(t.expected),signed(t.luck)])]))+
 board('Championship bracket',bracket)+board('Consolation bracket · recorded games',con)+
 (coverage?'<h2>Weekly scores</h2><p>'+regular.length+' of '+coverage.expected_regular+' regular games. '+(y===2006?'No separate consolation scores were verified.':'')+'</p>'+select('week','Week',[['all','All regular weeks'],...[...new Set(regular.map(r=>r.w))].map(w=>[w,'Week '+w])],'all')+'<div id="weeks"></div>':'')+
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
// Ratings: all-play skill, schedule luck and composite scores from regular-season weekly scores (2005 has none).
// All-play share = teams outscored that week ÷ other teams (ties count half). Schedule luck = wins (ties half) − all-play wins.
const allPlay=new Map(),seasonLuck=[];
if(historic){
 const weeks=new Map(),bySeason=new Map();
 for(const r of results.filter(r=>r.phase==='Regular'&&r.y!==2005)){const k=r.y+'-'+r.w;if(!weeks.has(k))weeks.set(k,[]);weeks.get(k).push(r)}
 for(const rows of weeks.values())for(const r of rows){
  const share=(rows.filter(o=>o!==r&&r.pf>o.pf).length+rows.filter(o=>o!==r&&r.pf===o.pf).length/2)/(rows.length-1);
  const won=r.r==='W'?1:r.r==='T'?.5:0;
  const a=allPlay.get(r.id)||{n:0,share:0,w:0,cw:0,cl:0,ct:0};
  a.n++;a.share+=share;a.w+=won;
  if(Math.abs(r.pf-r.pa)<5){if(r.r==='W')a.cw++;else if(r.r==='L')a.cl++;else a.ct++}
  allPlay.set(r.id,a);
  const key=r.y+'|'+r.id,s=bySeason.get(key)||{y:r.y,id:r.id,n:0,share:0,w:0};
  s.n++;s.share+=share;s.w+=won;bySeason.set(key,s)
 }
 for(const s of bySeason.values())seasonLuck.push({...s,luck:s.w-s.share})
}
const RATING_MIN_SEASONS=5;
const zScores=(rows,f)=>{const v=rows.map(f),m=mean(v),d=sd(v)||1;return v.map(x=>(x-m)/d)};
const ratingRows=(()=>{
 if(!historic)return [];
 const rows=profiles.filter(c=>c.eligible.length>=RATING_MIN_SEASONS&&allPlay.has(c.id)).map(c=>{
  const a=allPlay.get(c.id),p=c.postseason;
  return {c,id:c.id,ap:a.share/a.n,apWins:a.share,games:a.n,luck:a.w-a.share,perSeason:(a.w-a.share)/a.n*14,
   close:[a.cw,a.cl,a.ct].join('–'),tp:(p.w+p.t/2+2)/(p.n+4)}
 });
 if(rows.length<2)return rows;
 const zAp=zScores(rows,r=>r.ap),zTp=zScores(rows,r=>r.tp),zXt=zScores(rows,r=>r.c.titleDelta),zRes=zScores(rows,r=>r.c.rating);
 rows.forEach((r,i)=>{r.skillRaw=.6*zAp[i]+.2*zTp[i]+.2*zXt[i]});
 const zSkill=zScores(rows,r=>r.skillRaw);
 rows.forEach((r,i)=>{r.skill=50+10*zSkill[i];r.results=50+10*zRes[i];r.overall=(r.skill+r.results)/2});
 return rows.sort((a,b)=>b.overall-a.overall||people[a.id].localeCompare(people[b.id]))
})();
const ratingFor=id=>ratingRows.find(r=>r.id===id);
const score=x=>Math.round(x);
const ratingsNote='<details><summary>How the ratings work</summary>'+
 '<p><strong>All-play win %</strong> compares each regular-season score with every other team’s score that week, as if each team played the whole league every week. It removes the schedule, so it is the purest measure of scoring strength. Ties count half.</p>'+
 '<p><strong>Schedule luck</strong> is actual regular-season wins minus all-play wins (the sum of each week’s all-play share). Luck per season scales it to 14 games. Positive means the schedule handed out extra wins.</p>'+
 '<p><strong>Skill</strong> = 60% all-play win % + 20% title-path playoff win % + 20% titles above expected. Each part is a z-score across managers with '+RATING_MIN_SEASONS+'+ record seasons, and the total is rescaled so 50 is average and 10 points is one standard deviation. Title-path win % skips 3rd- and 5th-place games and adds two wins and two losses to every manager so small samples do not swing it.</p>'+
 '<p><strong>Results</strong> rescales the existing all-time rating (40% titles above expected, 30% playoff trips above expected, 30% win rate above .500) to the same scale. <strong>Overall</strong> is the average of Skill and Results.</p>'+
 '<p>Moves per season are shown for context but are not scored: they mix waiver adds, drops and trades. 2005 has no game scores and is excluded. '+(!formats[years[0]]?.done?years[0]+' is in progress and its games count.':'')+'</p></details>';
const ratingColumns=[
 r=>ratingRows.indexOf(r)+1,r=>people[r.id],r=>r.overall,r=>r.skill,r=>r.results,
 r=>r.ap,r=>r.c.rate,r=>r.luck,r=>r.perSeason,r=>allPlay.get(r.id).cw,
 r=>r.c.postseason.n?(r.c.postseason.w+r.c.postseason.t/2)/r.c.postseason.n:null,r=>boomRate(r.id),r=>bustRate(r.id),r=>r.c.txAvg
];
let ratingSort={column:2,ascending:false};
function ratingTable(){
 const {column,ascending}=ratingSort;
 const rows=ratingRows.slice().sort((a,b)=>{
  const x=ratingColumns[column](a),y=ratingColumns[column](b);
  if(x==null||y==null)return x==null&&y==null?0:x==null?1:-1;
  return (ascending?1:-1)*(typeof x==='string'?x.localeCompare(y):x-y)||ratingRows.indexOf(a)-ratingRows.indexOf(b)
 });
 let i=0;
 return table('#|Manager|Overall|Skill|Results|All-play %|Win %|Schedule luck|Luck / season|Close games (<5)|Title-path W–L–T|Boom %|Bust %|Moves / season',rows.map(r=>[ratingRows.indexOf(r)+1,link(r.id),'<strong>'+score(r.overall)+'</strong>',score(r.skill),score(r.results),pct(r.apWins,r.games),r.c.pct,signed(r.luck,1),signed(r.perSeason,2),r.close,r.c.postseason.n?r.c.postseason.record:'—',boomRate(r.id)!=null?(100*boomRate(r.id)).toFixed(1)+'%':'—',bustRate(r.id)!=null?(100*bustRate(r.id)).toFixed(1)+'%':'—',r.c.txAvg!=null?r.c.txAvg.toFixed(1):'—']))
  .replace(/<th(?=[ >])([^>]*)>(.*?)<\/th>/g,(_,attrs,label)=>{
   const n=i++,active=n===column;
   return '<th'+attrs+' scope="col"'+(active?' aria-sort="'+(ascending?'ascending':'descending')+'"':'')+'><button data-rating-sort="'+n+'">'+label+' <span aria-hidden="true">'+(active?(ascending?'↑':'↓'):'↕')+'</span></button></th>'
  })
}
function bindRatingSort(){
 const target=$('ratingTable');
 if(!target)return;
 target.onclick=e=>{
  const button=e.target.closest('[data-rating-sort]');if(!button)return;
  const column=Number(button.dataset.ratingSort);
  if(!ratingColumns[column])return;
  ratingSort={column,ascending:ratingSort.column===column?!ratingSort.ascending:column===0||column===1};
  target.innerHTML=ratingTable();
  target.querySelector('[data-rating-sort="'+column+'"]')?.focus({preventScroll:true})
 }
}
function ratings(){
 const R=ratingRows;
 if(!R.length){$('main').innerHTML=title('League history','Ratings','Not enough seasons to rate.');return}
 const seasons=seasonLuck.slice().sort((a,b)=>b.luck-a.luck||a.y-b.y);
 const seasonRecord=s=>seasonRows[s.y]?.find(t=>t.manager_id===s.id)?.record??'—';
 const short=profiles.filter(c=>!R.some(r=>r.id===c.id)).sort((a,b)=>people[a.id].localeCompare(people[b.id]));
 const luckTable=rows=>table('#|Manager|Season|Regular record|All-play wins|Schedule luck',rows.map((s,i)=>[i+1,link(s.id),seasonLink(s.y),seasonRecord(s),s.share.toFixed(1),signed(s.luck,1)]));
 $('main').innerHTML=title('League history','Ratings','Skill, results and luck for managers with '+RATING_MIN_SEASONS+'+ record seasons. All-play and luck use every regular-season week since 2004, except 2005.')+
 '<h2>Manager ratings</h2>'+
 '<div id="ratingTable">'+ratingTable()+'</div>'+
 '<p>Close games are regular-season games decided by under 5 points (W–L–T). Title-path games exclude 3rd- and 5th-place games. Boom and bust weeks score at least 25% above or below that week’s league average.</p>'+luckScatter()+
 '<div class="profile-grid"><div><h2>Luckiest seasons</h2>'+luckTable(seasons.slice(0,10))+'</div><div><h2>Unluckiest seasons</h2>'+luckTable(seasons.slice(-10).reverse())+'</div></div>'+
 (short.length?'<details><summary>Short tenures · fewer than '+RATING_MIN_SEASONS+' record seasons ('+short.length+')</summary><p>'+short.map(c=>{const a=allPlay.get(c.id);return link(c.id)+(a?' · all-play '+pct(a.share,a.n)+', luck '+signed(a.w-a.share,1):' · no scored games')}).join('<br>')+'</p></details>':'')+
 ratingsNote;
 bindRatingSort()
}
// Boom/bust rates, luck vs skill scatter, career arcs and trade impact (regular-season weekly scores; 2005 has none).
// Boom = a week at least 25% above that week's league average; bust = at least 25% below.
const weekShare=new Map(),boomBust=new Map();
if(historic){
 const weeks=new Map();
 for(const r of results.filter(r=>r.phase==='Regular'&&r.y!==2005)){const k=r.y+'-'+r.w;if(!weeks.has(k))weeks.set(k,[]);weeks.get(k).push(r)}
 for(const rows of weeks.values()){
  const avg=mean(rows.map(r=>r.pf));
  for(const r of rows){
   weekShare.set(r.t.team_id+'|'+r.w,(rows.filter(o=>o!==r&&r.pf>o.pf).length+rows.filter(o=>o!==r&&r.pf===o.pf).length/2)/(rows.length-1));
   const b=boomBust.get(r.id)||{n:0,boom:0,bust:0};b.n++;if(r.pf>=1.25*avg)b.boom++;if(r.pf<=0.75*avg)b.bust++;boomBust.set(r.id,b)
  }
 }
}
const boomRate=id=>{const b=boomBust.get(id);return b?.n?b.boom/b.n:null};
const bustRate=id=>{const b=boomBust.get(id);return b?.n?b.bust/b.n:null};
const boomText=id=>{const b=boomBust.get(id);return b?.n?pct(b.boom,b.n)+' / '+pct(b.bust,b.n):'—'};
const svgText=(x,y,s,attrs='')=>'<text x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" '+attrs+'>'+esc(s)+'</text>';
function luckScatter(focus){
 const R=ratingRows;if(R.length<2)return '';
 const W=640,H=420,L=56,Rm=16,T=16,B=48;
 const xs=R.map(r=>r.ap),ys=R.map(r=>r.c.rate);
 const lo=Math.floor(Math.min(...xs,...ys)*50)/50-.01,hi=Math.ceil(Math.max(...xs,...ys)*50)/50+.01;
 const px=v=>L+(v-lo)/(hi-lo)*(W-L-Rm),py=v=>H-B-(v-lo)/(hi-lo)*(H-T-B);
 const ticks=[];for(let v=Math.ceil(lo*50)/50;v<=hi+1e-9;v+=.02)ticks.push(v);
 const grid=ticks.map(v=>'<path d="M'+L+' '+py(v).toFixed(1)+'H'+(W-Rm)+'" stroke="#e3e9e2"/><path d="M'+px(v).toFixed(1)+' '+T+'V'+(H-B)+'" stroke="#e3e9e2"/>'+svgText(L-6,py(v)+4,(v*100).toFixed(0)+'%','text-anchor="end"')+svgText(px(v),H-B+16,(v*100).toFixed(0)+'%','text-anchor="middle"')).join('');
 // Place labels greedily (biggest luck first) and skip any that would overlap; hover shows every name.
 const boxes=R.map(r=>({x:px(r.ap)-7,y:py(r.c.rate)-7,w:14,h:14})),labels=new Map();
 const hit=b=>b.x<L||b.x+b.w>W-Rm||b.y<T-4||b.y+b.h>H-B||boxes.some(o=>b.x<o.x+o.w&&o.x<b.x+b.w&&b.y<o.y+o.h&&o.y<b.y+b.h);
 for(const r of R.slice().sort((a,b)=>(b.id===focus)-(a.id===focus)||Math.abs(b.luck)-Math.abs(a.luck))){
  if(focus&&r.id!==focus)continue;
  const x=px(r.ap),y=py(r.c.rate),w=people[r.id].length*6.6+4;
  for(const [bx,by,anchor] of [[x+9,y-7,'start'],[x-9-w,y-7,'end'],[x-w/2,y-24,'middle'],[x-w/2,y+9,'middle']]){
   const b={x:bx,y:by,w,h:15};if(hit(b))continue;boxes.push(b);
   labels.set(r.id,svgText(anchor==='start'?bx:anchor==='end'?bx+w:bx+w/2,by+11.5,people[r.id],'text-anchor="'+anchor+'"'+(r.id===focus?' font-weight="700"':'')));break
  }
 }
 const dots=R.slice().sort((a,b)=>(a.id===focus)-(b.id===focus)).map(r=>{
  const on=r.id===focus,lucky=r.luck>=0,x=px(r.ap),y=py(r.c.rate);
  const fill=focus&&!on?'#c9d3cb':lucky?'#147256':'#b5452f';
  const label=labels.get(r.id)||'';
  return '<a href="#team/'+r.id+'"><circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+(on?8:5.5)+'" fill="'+fill+'"'+(on?' stroke="#0d312f" stroke-width="2"':'')+'><title>'+esc(people[r.id])+' · all-play '+pct(r.apWins,r.games)+' · win '+r.c.pct+' · luck '+signed(r.luck,1)+' wins</title></circle></a>'+label
 }).join('');
 return '<section class="panel chartPanel"><div class="line"><h2>Luck vs. skill</h2><small><span style="color:#147256">●</span> more wins than scores earned &nbsp; <span style="color:#b5452f">●</span> fewer</small></div>'+
  '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Scatter of all-play win percentage against actual win percentage for rated managers. Points above the diagonal won more than their scores earned.">'+grid+
  '<path d="M'+px(lo)+' '+py(lo)+'L'+px(hi)+' '+py(hi)+'" stroke="#8a9a8f" stroke-dasharray="5 5"/>'+svgText(px(hi)-4,py(hi)+16,'Wins match scoring','text-anchor="end" fill="#6b7d72"')+
  dots+svgText((L+W-Rm)/2,H-8,'All-play win % (skill)','text-anchor="middle" font-weight="600"')+svgText(14,(T+H-B)/2,'Actual win % (results)','text-anchor="middle" font-weight="600" transform="rotate(-90 14 '+((T+H-B)/2)+')"')+'</svg>'+
  '<p>Each dot is a manager with '+RATING_MIN_SEASONS+'+ record seasons (hover or tap a dot for its name and numbers). Above the dashed line means more regular-season wins than weekly scores earned; the distance is schedule luck.</p></section>'
}
function careerArc(c){
 const rows=c.rows.filter(t=>t.season!==2005&&t.era!=null);if(rows.length<2)return '';
 const W=640,H=260,L=48,Rm=16,T=20,B=40,first=rows[0].season,last=rows.at(-1).season;
 const vals=rows.map(t=>t.era),lo=Math.min(.8,Math.floor(Math.min(...vals)*20)/20),hi=Math.max(1.2,Math.ceil(Math.max(...vals)*20)/20);
 const px=y=>L+(last===first?0:(y-first)/(last-first))*(W-L-Rm),py=v=>H-B-(v-lo)/(hi-lo)*(H-T-B);
 const ticks=[];for(let v=lo;v<=hi+1e-9;v+=.1)ticks.push(+v.toFixed(2));
 const grid=ticks.map(v=>'<path d="M'+L+' '+py(v).toFixed(1)+'H'+(W-Rm)+'" stroke="'+(Math.abs(v-1)<1e-9?'#8a9a8f':'#e3e9e2')+'"'+(Math.abs(v-1)<1e-9?' stroke-dasharray="5 5"':'')+'/>'+svgText(L-6,py(v)+4,v.toFixed(1)+'×','text-anchor="end"')).join('');
 let path='',prev=null;
 for(const t of rows){path+=(prev!=null&&t.season===prev+1?'L':'M')+px(t.season).toFixed(1)+' '+py(t.era).toFixed(1);prev=t.season}
 const dots=rows.map(t=>{const fill=t.finish===1?'#c8961e':t.playoffs?'#147256':'#9aa8a0';return '<a href="#season/'+t.season+'"><circle cx="'+px(t.season).toFixed(1)+'" cy="'+py(t.era).toFixed(1)+'" r="'+(t.finish===1?7:5)+'" fill="'+fill+'"><title>'+t.season+' · '+eraLabel(t.era)+' league average · '+t.record+(t.finish?' · finished #'+t.finish:'')+'</title></circle></a>'}).join('');
 const labels=rows.filter((t,i)=>i===0||i===rows.length-1||(t.season%5===0&&t.season-first>=2&&last-t.season>=2)).map(t=>svgText(px(t.season),H-B+18,String(t.season),'text-anchor="middle"')).join('');
 const best=high(rows,t=>t.era),worst=high(rows,t=>-t.era);
 return '<section class="panel chartPanel"><div class="line"><h2>Career arc · scoring vs. league</h2><small><span style="color:#c8961e">●</span> title &nbsp; <span style="color:#147256">●</span> playoffs &nbsp; <span style="color:#9aa8a0">●</span> missed</small></div>'+
  '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Scoring index by season for '+esc(people[c.id])+'. Best '+best.season+' at '+eraLabel(best.era)+', lowest '+worst.season+' at '+eraLabel(worst.era)+'.">'+grid+'<path d="'+path+'" fill="none" stroke="#105942" stroke-width="2.5"/>'+dots+labels+'</svg>'+
  '<p>Points per game divided by that season’s league average; 1.0× is average. Peak: '+seasonLink(best.season)+' ('+eraLabel(best.era)+'). Low: '+seasonLink(worst.season)+' ('+eraLabel(worst.era)+'). 2005 is excluded.</p></section>'
}
// Trade impact: all-play % in regular-season weeks before vs. after the trade week, same season.
// Week 1 starts the Tuesday after Labor Day; the trade's own week is left out; each side needs 2+ weeks.
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function tradeWeek(season,date){
 const m=MONTHS.indexOf(String(date).slice(0,3)),d=parseInt(String(date).slice(4),10);if(m<0||!d)return null;
 const labor=new Date(Date.UTC(season,8,1));while(labor.getUTCDay()!==1)labor.setUTCDate(labor.getUTCDate()+1);
 const when=Date.UTC(m<2?season+1:season,m,d),start=labor.getTime()+864e5;
 return when<start?0:Math.floor((when-start)/(7*864e5))+1
}
const tradeImpact=new Map();
if(historic)for(const g of tradeGroups.filter(tradeDone)){
 const y=g[0].season,f=formats[y];if(y===2005||!f)continue;
 const wk=tradeWeek(y,g[0].date);if(wk==null)continue;
 const sides={};
 for(const teamId of new Set(g.flatMap(r=>[r.giving_team,r.receiving_team]))){
  const share=w=>weekShare.get(teamId+'|'+w);
  const before=[],after=[];
  for(let w=1;w<=f.played;w++){const s=share(w);if(s==null)continue;if(w<wk)before.push(s);else if(w>wk)after.push(s)}
  sides[teamId]=before.length>=2&&after.length>=2?{before:mean(before),after:mean(after),change:mean(after)-mean(before),nb:before.length,na:after.length}:{week:wk,nb:before.length,na:after.length}
 }
 tradeImpact.set(g[0].trade_id,{season:y,week:wk,sides})
}
const pts=x=>(x>0?'+':'')+(100*x).toFixed(1);
function impactBadge(tradeId,teamId){
 const s=tradeImpact.get(tradeId)?.sides[teamId];if(!s)return '';
 if(s.change==null)return '<p class="impact">Trade impact: not measured ('+(s.nb<2?'too early':'too late')+' in the season)</p>';
 return '<p class="impact '+(s.change>=0?'up':'down')+'">All-play '+(100*s.before).toFixed(0)+'% → '+(100*s.after).toFixed(0)+'% · '+pts(s.change)+' pts</p>'
}
function tradeImpactSection(){
 const sides=[...tradeImpact.values()].flatMap(t=>Object.entries(t.sides).filter(([,s])=>s.change!=null).map(([teamId,s])=>({teamId,id:teams[teamId].manager_id,season:t.season,week:t.week,...s})));
 // Two trades by one team in the same week share one before/after window; count it once.
 const seen=new Set();for(let i=sides.length-1;i>=0;i--){const k=sides[i].teamId+'|'+sides[i].week;if(seen.has(k))sides.splice(i,1);else seen.add(k)}
 if(!sides.length)return '';
 const trades=[...tradeImpact.values()].filter(t=>Object.values(t.sides).every(s=>s.change!=null)).length;
 const row=(s,i)=>[i+1,link(s.id),'<a href="#trades/'+s.season+'">'+s.season+'</a>','Week '+s.week,(100*s.before).toFixed(1)+'%',(100*s.after).toFixed(1)+'%','<strong>'+pts(s.change)+'</strong>'];
 const sorted=sides.slice().sort((a,b)=>b.change-a.change);
 const byMgr=ids.map(id=>{const m=sides.filter(s=>s.id===id);return {id,n:m.length,avg:mean(m.map(s=>s.change)),up:m.filter(s=>s.change>0).length}}).filter(m=>m.n).sort((a,b)=>b.avg-a.avg||b.n-a.n);
 const head='#|Manager|Season|Trade week|All-play before|All-play after|Change (pts)';
 return '<section class="tradeImpact"><h2>Trade impact</h2><p>For each completed trade, a team’s all-play win % in regular-season weeks before the trade week is compared with the weeks after it, in the same season. '+trades+' trades had at least two weeks on both sides; a team’s trades in the same week are counted once. The change shows how the team scored afterward, not proof the trade caused it: injuries, byes and other moves count too.</p>'+
  '<h3>Biggest boosts after a trade</h3>'+table(head,sorted.slice(0,10).map(row))+'<h3>Biggest drops after a trade</h3>'+table(head,sorted.slice(-10).reverse().map(row))+
  '<h3>Managers by average trade impact</h3>'+table('Manager|Trades measured|Improved afterward|Average change (pts)',byMgr.map(m=>[link(m.id),m.n,m.up+' of '+m.n,pts(m.avg)]))+'</section>'
}
