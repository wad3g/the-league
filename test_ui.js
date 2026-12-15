const fs=require('fs'),vm=require('vm'),assert=require('assert')
const src=fs.readFileSync('demo/index.html','utf8').split('<script>')[1].split('</script>')[0]
const fields={}
const get=id=>fields[id]??={value:'',insertAdjacentHTML(_,s){this.innerHTML+=s}}
const location={hash:'#home'}
const context=vm.createContext({location,document:{getElementById:get},window:{scrollTo(){}},assert})
const run=code=>vm.runInContext(code,context)
get('phase').value='All games'
get('sort').value='titles'
get('week').value='all'
run(src)
assert(get('board').innerHTML.includes('Avery'))
get('query').value='foxes'
get('query').oninput()
assert(!get('board').innerHTML.includes('Drew'))
get('query').value=''
for(const page of ['home','season/2020','records','compare','manager/'+run('ids[0]'),'data']){
 location.hash='#'+page
 run('render()')
 assert(get('main').innerHTML.includes('<h1>'))
 if(page==='data')continue
 for(const p of run('phases')){
   get('phase').value=p
   if(page.startsWith('season')){get('week').value='2';get('week').onchange();assert(get('weeks').innerHTML.includes('Regular'))}
   else get('phase').onchange()
 }
}
run(`
assert.equal(results.length,768)
assert.equal(stat(results).w,384)
assert.equal(stat(results).l,384)
assert.equal(stat([{r:'T',pf:4,pa:4}]).pct,'50.0%')
assert.equal(filterPhase(results,'Regular').length,672)
assert.equal(filterPhase(results,'Regular + playoffs').length,720)
assert.equal(filterPhase(results,'Consolation').length,48)
for(const id of ids){
 const c=career(id,results,db.teams)
 assert.equal(c.n,96)
 assert.equal(c.nSeasons,6)
 assert.equal(c.finals.length,6)
 for(const b of ids.filter(x=>x!==id)){
  const a1=stat(results.filter(r=>r.id===id&&r.opp===b))
  const a2=stat(results.filter(r=>r.id===b&&r.opp===id))
  assert.equal(a1.w,a2.l)
  assert.equal(a1.pf,a2.pa)
 }
}
`)
console.log('Page functions, filters, team search, ties, and 56 directed pairings passed')
location.hash=''
run('render()')
assert(get('board').innerHTML.includes('Avery'))
