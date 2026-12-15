const fs=require('fs'),vm=require('vm'),assert=require('assert')
const src=fs.readFileSync(fs.existsSync('public/index.html')?'public/index.html':'docs/index.html','utf8').split('<script>')[1].split('</script>')[0]
const fields={}
const get=id=>fields[id]??={value:'',insertAdjacentHTML(_,s){this.innerHTML+=s}}
const location={hash:''},context=vm.createContext({location,document:{getElementById:get},window:{scrollTo(){}},assert})
const run=code=>vm.runInContext(code,context)
get('phase').value='All games'
get('sort').value='rate'
get('week').value='all'
run(src)
run(`
assert(historic && !db.meta.sample)
const teams26=db.teams.filter(t=>t.season===2026)
assert.equal(teams26.length,14)
assert.equal(db.games.filter(g=>g.season===2026&&g.phase==='Regular').length,98)
assert.equal(db.meta.warnings.length,0)
for(const team of teams26){
 const logged=stat(results.filter(r=>r.t===team && r.phase==='Regular'))
 const actual=totalsFor([team])
 assert.equal(logged.record,actual.record)
 assert.equal(fmt(logged.pf),fmt(actual.pf))
 assert.equal(fmt(logged.pa),fmt(actual.pa))
 assert.equal(team.finish,null)
}
`)
console.log('Verified current regular season against all team schedules')
