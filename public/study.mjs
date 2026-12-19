// Pure scheduling and practice logic. All calendar dates represent local days.
export function dateKey(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}
export function shift(key, n) {
  const d = new Date(key+'T12:00:00')
  d.setDate(d.getDate()+n)
  return dateKey(d)
}
export const today = () => dateKey()
export const normal = s => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ').replace(/^(a|an|the) /,'').replace(/[.,?!]+$/,'')
export const cards = d => d.cards.map((c,i)=>({...c,i, stat:d.stats[i] || {right:0, n:0, run:0, due:'', last:''}}))

// A Beta(1,1) prior plus observed binary grades gives a smoothed recall estimate.
export const recall = s => (1+s.right)/(2+s.n)
export const due = d => cards(d).filter(c=>c.stat.due<=today()).length
export const learned = d => cards(d).filter(c=>c.stat.run>=2).length
export const score = d => Math.round(100*learned(d)/Math.max(1,d.cards.length))
export function queue(d, day=today()) {
  const priority = c => c.stat.due > day ? 2 : c.stat.n && !c.stat.run ? 0 : 1
  return cards(d).sort((a,b)=>priority(a)-priority(b) ||
      recall(a.stat)-recall(b.stat) || a.stat.last.localeCompare(b.stat.last) || a.i-b.i)
}
export function grade(s, ok, day=today()) {
  const run = ok ? s.run+1 : 0
  const delay = [0,1,3,7,14,30][Math.min(5,run)]
  return {run, n:s.n+1, right:s.right+Number(ok), last:day, due:shift(day,delay)}
}
export function shuffled(list) {
  const a=list.slice()
  for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]] }
  return a
}
export function question(d, c, level) {
  // New questions start with a small choice set. Better performance removes the hints.
  const other = [...new Set(d.cards.map(x=>x.term).filter(x=>normal(x)!==normal(c.term)))]
  const difficulty = level==='auto' ? (recall(c.stat)>=.75 ? 'write' : recall(c.stat)>.5 ? 'four' : 'two') : level
  const n = difficulty==='two'?1:3
  return difficulty==='write'||!other.length ? [] : shuffled([c.term,...shuffled(other).slice(0,n)])
}
export function plan(d, limit, start=today()) {
  const end=d.exam || shift(start,6)
  if (end<start) return []
  const planner = cards(d).map(c=>({ ...c, next:c.stat.due||start }))
  const result=[]
  for(let day=start;day<=end && result.length<31;day=shift(day,1)) {
    const set = planner.filter(c=>c.next<=day).sort((a,b)=>a.next.localeCompare(b.next)||
        recall(a.stat)-recall(b.stat)||a.i-b.i).slice(0,limit)
    for(const c of set) c.next=shift(day,recall(c.stat)<.5?1:3)
    result.push({day,set})
  }
  return result
}
export function week(history, day=today()) {
  const monday=shift(day,-((new Date(day+'T12:00:00').getDay()+6)%7))
  return Array.from({length:7},(_,i)=>{
    const key=shift(monday,i)
    return {key, count:history.filter(h=>h.day===key).length}
  })
}
