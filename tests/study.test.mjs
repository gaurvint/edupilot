import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {grade,queue,score,recall,plan,shift,week,normal,question} from '../public/study.mjs'
const deck=()=>JSON.parse(readFileSync('public/samples.json'))[0]
const day='2026-12-31'
test('Local dates cross year boundaries',()=>assert.equal(shift(day,1),'2027-01-01'))
test('The prior and two successes shift recall and difficulty',()=>{
 const d=deck(), c=queue(d)[0]
 assert.equal(recall(c.stat),.5)
 assert.equal(question(d,c,'auto').length,2)
 c.stat=grade(c.stat,true,day)
 assert.equal(question(d,c,'auto').length,4)
 c.stat=grade(c.stat,true,day)
 assert.equal(recall(c.stat),.75)
 assert.equal(question(d,c,'auto').length,0)
 assert.equal(c.stat.due,'2027-01-03')
 d.stats[c.i]=c.stat
 assert.equal(score(d),8)
 assert.equal(grade(c.stat,false,day).run,0)
})
test('A miss is prioritised before untouched or future items',()=>{
 const d=deck()
 d.stats[3]=grade(queue(d)[3].stat,false,day)
 assert.equal(queue(d,day)[0].i,3)
 assert.equal(plan(d,3,day)[0].set[0].i,3)
})
test('Exam date is inclusive, plan respects budget and postpones successes',()=>{
 const d=deck(); d.exam=shift(day,1)
 d.stats[0]=grade(queue(d)[0].stat,true,day)
 const days=plan(d,2,day)
 assert.equal(days.length,2);assert.equal(days[0].set.length,2)
 assert(!days[0].set.some(c=>c.i===0))
 assert.equal(plan(d,1,shift(day,2)).length,0)
})
test('The week starts on Monday and includes seven days',()=>{
 const days=week([{day},{day},{day:'2027-01-05'}],day)
 assert.equal(days[0].key,'2026-12-28'); assert.equal(days[3].count,2)
 assert.equal(days.length,7)
})
test('Written answers ignore articles, extra spaces and letter case',()=>{
 assert.equal(normal(' The VECTOR    CLOCK. '),normal('vector clock'))
})
test('Every multiple choice question includes exactly one correct term',()=>{
 for(const c of queue(deck()))assert.equal(question(deck(),c,'four').filter(v=>v===c.term).length,1)
})
import {available,explain} from '../public/tutor.mjs'
test('A missing or downloadable model is never started',async()=>{
 for(const status of ['unavailable','downloading','downloadable']){
  let requested=false
  const model={availability:async()=>status,create:()=>{requested=true}}
  assert.equal(await available(model),false)
  const result=await explain('test',[{text:'evidence'}],{text:'original',refs:[0]},model)
  assert.equal(result.text,'original')
  assert.equal(requested,false)
 }
})
test('On-device explanations use only retrieved passages and close the session',async()=>{
 let destroyed=false
 const model={availability:async()=>'available',create:async()=>({
    prompt:async text=>{assert(!text.includes('unrelated'));return 'Explained'},
    destroy:()=>{destroyed=true}
 })}
 const result=await explain('test',[{text:'unrelated'},{text:'evidence'}],{refs:[1]},model)
 assert.equal(result.mode,'local');assert(destroyed)
})
