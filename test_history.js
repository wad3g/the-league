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
assert(results.some(r=>r.y===2024&&r.pf===200.38&&people[r.id]==='Gangsters'))
assert(!db.games.some(g=>g.season===2005))
`)
assert(get('board').innerHTML.includes('Gangsters'))
assert(!/Most championships|Defending champion|Regular-season wins/i.test(get('main').innerHTML))
assert(get('main').innerHTML.includes('1,906 regular games'))
run(`
for (const [team,label] of Object.entries({'DROCK':'DROCK','Da Inevitable':'Team Ramrod','the nachos':'Supafly','The Dank Buds':'Supafly','shooting stars':'G-Unit','GimmeDemMayn':'BROe Montana','Tea Baggers':'18TIDE','Indestructable':'TrillBill','HippieKillers':'Ky','sluts.':'Ky'})) {
  assert(db.aliases.some(a=>a.team===team && a.manager===label), team)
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
for(const page of ['home','season/2026','season/2004','season/2005','records','compare','data','dashboard','champs',...run('ids').map(id=>'manager/'+id)]){
 location.hash='#'+page;run('render()')
 assert(get('main').innerHTML.includes('<h1>'))
 assert(!get('main').innerHTML.match(/undefined|NaN/),page)
}
console.log('Verified all views',run('ids.length'), 'profiles',run('sum(cov,c=>c.expected_regular)'))
