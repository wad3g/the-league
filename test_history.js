const fs=require('fs'),vm=require('vm'),assert=require('assert')
const src=fs.readFileSync(fs.existsSync('public/index.html')?'public/index.html':'docs/index.html','utf8').split('<script>')[1].split('</script>')[0]
const fields={}
const get=id=>fields[id]??={value:'',insertAdjacentHTML(where,s){this.innerHTML=where==='afterbegin'?s+this.innerHTML:this.innerHTML+s}}
const location={hash:''},context=vm.createContext({location,document:{getElementById:get},window:{scrollTo(){}},assert})
const run=code=>vm.runInContext(code,context)
get('phase').value='All games';get('sort').value='titles';get('week').value='all'
run(src)
run('assert(historic && years.length===23 && db.teams.length===286 && years.includes(2005))')
run(`
assert.equal(db.champions.filter(t=>people[t.manager_id]==='Outkast Allstarz').length,4)
assert.equal(yearRanges(db.teams.filter(t=>people[t.manager_id]==='THA GREEK').map(t=>t.season)),'2004–2005, 2007–2011, 2025–2026')
assert(results.some(r=>r.y===2024&&r.w===17&&r.pf===200.38&&people[r.id]==='Gangsters'))
assert(!db.games.some(g=>g.season===2005))
`)
assert(get('board').innerHTML.includes('Gangsters'))
assert(!/Most championships|Defending champion|Regular-season wins/i.test(get('main').innerHTML))
assert(get('main').innerHTML.includes('1,906 regular games'))
run(`
for (const [team,label] of Object.entries({'DROCK':'DROCK','Da Inevitable':'Team Ramrod','the nachos':'Supafly','The Dank Buds':'Supafly','shooting stars':'G-Unit','GimmeDemMayn':'BROe Montana','Tea Baggers':'18TIDE','Indestructable':'TrillBill','HippieKillers':'Ky','sluts.':'Ky'})) {
  assert(db.teams.some(a=>a.team===team && people[a.manager_id]===label), team)
}
for(const c of db.careers) {
 const ts=db.teams.filter(t=>t.manager_id===c.manager_id)
 const z=totalsFor(ts)
 assert.equal(c.seasons,ts.length)
 assert.equal(c.playoff_trips,ts.filter(t=>t.playoffs).length)
 assert.equal(c.titles,db.champions.filter(t=>t.manager_id===c.manager_id).length)
 if(z.n){assert.equal(c.wins,z.w);assert.equal(fmt(c.pf),fmt(z.pf))}
 else assert.equal(c.pf,null)
}
`)
for(const page of ['home','season/2026','season/2004','season/2005','records','compare','data','dashboard','champs','trends',...run('years').map(y=>'season/'+y),...run('ids').map(id=>'manager/'+id)]){
 location.hash='#'+page;run('render()')
 assert(get('main').innerHTML.includes('<h1>'))
 assert(!get('main').innerHTML.match(/undefined|NaN/),page)
}
console.log('Verified all views',run('ids.length'), 'profiles',run('sum(cov,c=>c.expected_regular)'))
run(`
const gang=ids.find(i=>people[i]==='Gangsters'),yean=ids.find(i=>people[i]==='Yean Hurrd'),old=ids.find(i=>people[i]==='Team Ramrod')
assert.equal(activeIds.size,14)
assert(!activeIds.has(old))
for(const id of [gang,yean])assert.equal(results.filter(r=>r.id===id&&r.phase==='Regular').length,313)
const meetings=rivalryRows(gang,'Regular').find(x=>x.opp===yean)
assert.equal(meetings.n,28)
assert.equal(rivalryRows(gang,'Playoffs').find(x=>x.opp===yean).n,3)
assert(rivalryRows(gang,'All games').some(x=>x.opp===old))
for(const id of activeIds){
 const rows=rivalryRows(id,'All games')
 assert(rows.every((r,i)=>r.opp!==id && (i===0||rows[i-1].n>=r.n)))
 assert.equal(sum(rows,r=>r.n),results.filter(r=>r.id===id).length)
}
compare(gang)
assert(!$('main').innerHTML.includes('id="b"'))
assert(!$('main').innerHTML.includes('Team Ramrod'))
assert.equal(($('duel').innerHTML.match(/<details/g)||[]).length,10)
$('limit').value='5';$('limit').onchange()
assert.equal(($('duel').innerHTML.match(/<details/g)||[]).length,5)
$('a').value=yean;$('a').onchange()
assert($('duel').innerHTML.includes('Yean Hurrd · 313 of 313'))
compare(old,gang)
assert($('duel').innerHTML.includes('Former member'))
assert($('duel').innerHTML.includes('class="series" open'))
records()
for(const mark of ['200.38','40.50','104.68','0.04','162.58','57.90','113.72','113.68'])assert($('marks').innerHTML.includes(mark))
assert(results.some(r=>r.y===2008&&r.w===2&&r.opp===yean&&r.pf===143.58&&r.pa===31.94))
$('phase').value='Playoffs';$('phase').onchange()
assert(!$('marks').innerHTML.includes('Yahoo record book'))
`)
console.log('Verified current-team rivalry choices, rankings, game logs and Yahoo record checks')
run(`
const person=name=>profiles.find(c=>people[c.id]===name)
assert.deepEqual(['Gangsters','Outkast Allstarz','Yean Hurrd','BROe Montana','The Don'].map(n=>person(n).titles),[5,4,3,3,3])
assert.equal(person('Outkast Allstarz').nSeasons,23)
assert.equal(new Set(db.champions.map(t=>t.manager_id)).size,8)
assert.equal(person('Gangsters').record,'169–144–0')
assert.equal(person('Gangsters').pct,'54.0%')
assert.equal(person('BROe Montana').appearances,6)
assert.equal(high(profiles,c=>c.tripDelta).id,gang)
assert.equal(person('Gangsters').tripDelta.toFixed(2),'3.98')
assert.equal(years.filter(y=>seasonRows[y].some(r=>r.seed===1&&r.finish===1)).length,5)
assert.equal(years.filter(y=>formats[y].done).length,22)
assert.equal(formats[2018].avg.toFixed(1),'107.8')
assert.equal(person('TrillBill').lastPlaces,5)
assert.equal(person('BROe Montana').bestRun,5)
assert.equal(high(recordRows,r=>r.era).season,2017)
assert.equal(high(recordRows,r=>r.luck).luck.toFixed(3),'4.148')
assert.equal(results.filter(r=>inTitlePath(r)&&r.r==='W').length,67)
assert.equal(results.filter(r=>r.phase==='Playoffs'&&roundOf(r)==='Championship').length,42)
location.hash='#team/'+gang;render()
assert($('main').innerHTML.includes('Finish by season'))
assert($('main').innerHTML.includes('Team history'))
assert($('main').innerHTML.includes('Title-path W–L–T'))
`)

run(`
for(const c of profiles){
 const markup=aliasTimeline(c)
 for(const t of c.ts)assert(markup.includes(esc(t.team)))
 assert.equal((markup.match(/<strong>/g)||[]).length,new Set(c.ts.map(t=>t.team)).size)
}
`)
console.log('All 10 plan benchmarks and 286 historical names checked')
run(`
location.hash='#home';render()
assert($('main').innerHTML.includes('The League Record Book'))
for(const [i,label] of ['Playoffs','Podiums','Era index'].entries()){
 $('mode'+i).onclick()
 assert($('board').innerHTML.includes(label))
 assert.equal(($('board').innerHTML.match(/<th scope/g)||[]).length,9)
}
$('query').value="Marking W's";$('query').oninput()
assert($('board').innerHTML.includes('Free W’s'))
`)
