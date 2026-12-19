import {available,explain} from './tutor.mjs'
import icons from './assets/icons.js'
import {read, write} from './storage.js'
import {today,week,normal,queue,due,learned,score,grade,question,plan,cards,recall} from './study.mjs'

const $ = selector=>document.querySelector(selector)
const modal=$('#modal'), view=$('#view')
const esc = text => String(text??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon = (key,size=20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key].map(([shape,attrs])=>`<${shape} ${Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')}/>`).join('')}</svg>`
const button=(action,text,cls='',attr='')=>`<button type="button" data-do="${action}" class="${cls}" ${attr}>${text}</button>`
const glyph=(action,key,label)=>button(action,icon(key,19),'bare',`aria-label="${label}" title="${label}"`)
const fmt=(key,options={month:'short',day:'numeric'})=>new Date(key+'T12:00:00').toLocaleDateString('en-GB',options)
const names={home:'Dashboard',library:'My library',tutor:'AI tutor',flash:'Flashcards',quiz:'Quizzes',plan:'Study plan',progress:'Progress',notes:'Study notes'}
const navIcons=['LayoutDashboard','Library','Sparkles','Layers','ListChecks','CalendarDays','ChartNoAxesColumn']
const small=(d)=>`<span class="tile c${d.color}">${icon(d.icon,22)}</span>`
const count=(n,s)=>n+' '+s+(n===1?'':'s')
let cloud=false, state, samples, canExplain=false, page='home', session, transient=false, toastTimer, preferAI=false, busy=false
const selected=()=>state.docs.find(d=>d.id===state.active)||state.docs[0]
function notify(text) {
  const n=$('#notice');n.textContent=text;n.hidden=false
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.hidden=true,4300)
}
function save(){
  if(!transient) write(state).catch(()=>{transient=true;notify('Storage unavailable. Changes will last only in this tab.');render()})
}
async function api(route,options={}) {
  const r=await fetch('/api/'+route,options)
  const body=await r.json().catch(()=>({}))
  if(!r.ok) throw Error(typeof body.detail==='string'?body.detail:'Could not process that request. Check the input and try again.')
  return body
}
function panel(title,body){
  modal.innerHTML=`<div class="row"><h2>${title}</h2>${glyph('close','X','Close')}</div>${body}`
  if(!modal.open) modal.showModal()
}
function nav(){
  const routes=Object.keys(names).slice(0,7)
  const navButton=key=>button('go:'+key,icon(navIcons[routes.indexOf(key)])+names[key], 'nav '+(page===key?'on':''),page===key?'aria-current="page"':'')
  $('#sidebar').innerHTML=`<div class="brand"><span class="logo"></span>EduPilot${button('menu',icon('X'),'mobile bare','aria-label="Close sidebar"')}</div>
    <nav>${routes.slice(0,2).map(navButton).join('')}
    <div class="sectionlabel">Study tools</div>${routes.slice(2,6).map(navButton).join('')}
    <div class="sectionlabel">Insights</div>${navButton('progress')}</nav>
    <div class="bottom">${button('help',icon('CircleHelp')+'How to use','nav')}
    ${button('settings',`<span class="avatar">${esc(state.name.charAt(0).toUpperCase()||'S')}</span><span class="grow ell">${esc(state.name||'Student')}<small>Local workspace</small></span>${icon('Settings',18)}`,'profile')}</div>`
  $('#top').innerHTML=`<div class="inline">${button('menu',icon('Menu'),'mobile bare','aria-label="Open menu"')}<h1>${names[page]}</h1></div>
    <div class="inline">${button('search',icon('Search',18)+'<span>Search materials</span><kbd>⌘ K</kbd>','search','aria-label="Search materials"')}
    ${button('add',icon('Plus',18)+'<span>Add material</span>','primary','aria-label="Add material"')}</div>`
}
function go(key,id){
  if(id && state.docs.some(d=>d.id===id)){state.active=id;save()}
  session=null;page=key
  modal.close();menu(false);render();window.scrollTo(0,0)
}
function menu(open){document.body.classList.toggle('open',open);$('#shade').hidden=!open}
function empty(){
  return `<div class="box center empty">${icon('BookOpen',36)}<h2>Add your first material</h2><p>Upload a chapter or paste notes to start studying.</p>
    <div class="inline">${button('add','Add material','primary')}${button('samples','Restore samples','secondary')}</div></div>`
}
function chooser(){
  return `<div class="chooser"><label for="source">Material</label><select id="source">${state.docs.map(d=>`<option value="${d.id}" ${selected()===d?'selected':''}>${esc(d.title)}</option>`).join('')}</select></div>`
}
function row(d,detail=false){
  return `<div class="material">
    ${button('go:notes:'+d.id,small(d)+`<span class="ell">${esc(d.title)}<small>${esc(d.kind)} · ${count(d.pages,'page')}</small></span>`,'grow left')}
    <span class="cardcount">${icon('Layers',16)} ${count(d.cards.length,'card')}</span>
    <span class="meter"><span class="track"><span style="width:${score(d)}%"></span></span>${score(d)}%</span>
    ${detail?glyph('edit:'+d.id,'PencilLine','Edit material')+glyph('remove:'+d.id,'Trash2','Delete material'):glyph('go:notes:'+d.id,'ChevronRight','Open notes')}</div>`
}
function activity(){
  const days=week(state.history), n=days.reduce((a,b)=>a+b.count,0)
  return `<div class="box weekly"><div class="row"><h3>Weekly goal</h3>${glyph('settings','SlidersHorizontal','Adjust weekly goal')}</div>
    <div class="inline goal"><span class="ring" style="--deg:${Math.min(360,n/state.goal*360)}deg"><span>${icon('Target',28)}</span></span>
    <div><strong>${n} <span>/ ${state.goal}</span></strong><small>Questions reviewed</small></div></div>
    <div class="days">${days.map((day,i)=>`<div title="${day.key} · ${day.count} reviews" class="${day.key===today()?'current':''}"><b class="${day.count?'done':''}">${day.count?icon('Check',13):Number(day.key.slice(-2))}</b>${'MTWTFSS'[i]}</div>`).join('')}</div></div>`
}
function home(d){
  const deck=d.cards.length?d:state.docs.find(x=>x.cards.length)
  const target=deck||d
  const n=deck?Math.min(10,due(deck)||deck.cards.length):0
  const tools=[['tutor','Sparkles','Ask AI tutor','Find answers in your notes'],['flash','Layers','Flashcards','Review key concepts'],['quiz','ListChecks','Take a quiz','Test your understanding']]
  return `<div class="heroRow"><section class="hero"><div class="kicker">${icon('Zap',16)} ${state.history.length?'Continue studying':'Start studying'}</div>
    <h2>${esc(target.title)}</h2><p>${deck?count(n,'flashcard')+' <i></i> '+Math.ceil(n/2)+' min review':count(d.pages,'page')}</p>
    ${button(deck?'start:flash:'+deck.id:'go:notes', (deck?'Start review':'Read notes')+icon('ArrowRight',18),'primary')}</section>
    ${activity()}</div>
    <h2 class="blocktitle">Quick actions</h2><div class="quick">${tools.map(([key,ico,title,hint],i)=>button('go:'+key,`<span class="tile c${i}">${icon(ico,23)}</span><span class="grow">${title}<small>${hint}</small></span>${icon('ArrowUpRight',17)}`,'box action')).join('')}</div>
    <div class="row blocktitle"><h2>Study materials</h2>${button('go:library','View library '+icon('ArrowRight',15),'link')}</div>
    <div class="box rows">${state.docs.slice(0,4).map(x=>row(x)).join('')}</div>`
}
function library(){
  return `<div class="row blocktitle first"><h2>${count(state.docs.length,'material')}</h2>${button('samples','Restore sample notes','link')}</div><div class="box rows">${state.docs.map(d=>row(d,true)).join('')}</div><p>Progress shows the share of cards answered correctly twice in a row.</p>`
}
function toolsFor(d){
  return `<div class="inline wrap">${button('go:tutor',icon('Sparkles',17)+'Ask tutor','secondary')}${button('go:flash',icon('Layers',17)+'Flashcards','secondary')}${button('go:quiz',icon('ListChecks',17)+'Quiz','primary')}</div>`
}
function notes(d){
  return `<div class="row wrap">${chooser()}${toolsFor(d)}</div><div class="box pad paper"><div class="row"><h2>${esc(d.title)}</h2>${glyph('edit:'+d.id,'PencilLine','Edit material')}</div>
    <p>${esc(d.kind)} · ${count(d.pages,'page')} · ${count(d.cards.length,'flashcard')}</p>
    ${['Past paper','Syllabus'].includes(d.kind)?alignment(d):''}
    <h3>Key passages</h3><div class="outline">${d.overview.map(i=>button('jump:'+i,`<b>${i+1}</b><span>${esc(d.parts[i].text.split(/(?<=[.!?])\s/)[0].slice(0,175))}</span>`)).join('')}</div>
    <h3>Source text</h3>${d.parts.map((part,i)=>`<article id="p${i}" tabindex="-1"><small>Page ${part.page} · Passage ${i+1}</small>${esc(part.text)}</article>`).join('')}</div>`
}
function alignment(d){
  const other=state.docs.filter(x=>x!==d)
  return `<div class="alignment"><h3>Study by ${d.kind==='Syllabus'?'topic':'past question'}</h3>
    ${other.length?`<p>Match the first 15 topics or questions with a second material. Use semicolons or blank lines between topics.</p>
    <form id="align"><select aria-label="Reference notes" id="reference">${other.map(x=>`<option value="${x.id}">${esc(x.title)}</option>`).join('')}</select><button class="primary">Find relevant passages</button></form>
    <div id="aligned"></div>`:'<p>Add another material to match topics with your notes.</p>'}</div>`
}
async function align(form){
  const d=selected(), other=state.docs.find(x=>x.id===$('#reference').value)
  const mount=$('#aligned')
  const list=d.parts.flatMap(p=>p.text.split(/(?<=\?)\s+|\s*;\s*/)).filter(x=>x.length>3).slice(0,15)
  const submit=form.querySelector('button');submit.disabled=true;submit.textContent='Matching…'
  try{
    const matches=await api('match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topics:list.map(x=>x.slice(0,500)),parts:other.parts})})
    mount.innerHTML=matches.map((ref,i)=>`<article><b>${esc(list[i])}</b><p>${ref===null?'No matching passage.':esc(other.parts[ref].text)}</p>${ref===null?'':button('openpart:'+other.id+':'+ref,'Read page '+other.parts[ref].page,'link')}</article>`).join('')||'<p>No topics found.</p>'
  }catch(e){notify(e.message)}
  finally{submit.disabled=false;submit.textContent='Find relevant passages'}
}
function refs(d, locs){
  return `<div class="inline wrap refs">${locs.map(i=>button('cite:'+i,icon('FileText',14)+'Page '+d.parts[i].page+' · #'+(i+1),'chip')).join('')}</div>`
}
function tutor(d){
  const turns=d.turns||[]
  const prompt=d.cards.slice(0,3).map(c=>button('ask:'+d.cards.indexOf(c),'Explain '+esc(c.term),'chip')).join('')
  return `<div class="row wrap">${chooser()}${turns.length?button('clear','Clear answers','link'):''}</div>
    <div class="box pad tutor">
    ${turns.length?turns.map(t=>`<div class="turn"><div class="bubble">${esc(t.q)}</div><strong>${icon('Sparkles',17)} ${({extract:'Source excerpts',missing:'No match',gemini:'Gemini · verify with sources',local:'On-device AI · check the sources',fallback:'Source excerpts · AI explanation unavailable'})[t.mode]}</strong><p class="answer">${esc(t.text)}</p>${refs(d,t.refs)}</div>`).join(''):`<div class="center welcome"><span class="tile c0">${icon('Sparkles',28)}</span><h2>What would you like to understand?</h2><p>Ask a question about ${esc(d.title)}. Open a citation to check the original passage.</p><div class="inline wrap">${prompt}</div></div>`}
    <form id="askForm"><div class="askbox"><input id="query" required maxlength="500" aria-label="Question" placeholder="Ask about this material…" autocomplete="off"><button class="primary" aria-label="Ask question">${icon('ArrowUp',20)}</button></div>
      ${canExplain?'<label class="inline"><input type="checkbox" id="useAI" '+(preferAI?'checked':'')+'>Explain using on-device AI</label>':'<small>Source search · Answers quote your notes. On-device AI is unavailable in this browser.</small>'}
    ${cloud?'<label class="inline"><input type="checkbox" id="gemini">Ask Gemini instead. This sends the question and matches to Google and may incur API charges.</label><input id="code" type="password" autocomplete="off" placeholder="Private study code" aria-label="Private study code" hidden>':''}
    </form></div>`
}
async function ask(q){
  const d=selected(),generate=Boolean($('#useAI')?.checked)
  if(busy||!q.trim())return
  const useCloud=Boolean($('#gemini')?.checked)
  preferAI=generate&&!useCloud
  busy=true
  const submit=$('#askForm button')
  submit.disabled=true;submit.textContent='…'
  try{
    const source=await api('ask',{method:'POST',headers:{'Content-Type':'application/json',...(useCloud?{'X-Study-Code':$('#code').value}:{})},
      body:JSON.stringify({parts:d.parts,query:q,generate:useCloud})})
    const result=preferAI?await explain(q,d.parts,source):source
    d.turns=[...(d.turns||[]),{q,...result}].slice(-12)
    save()
    if(page==='tutor'&&d===selected()){render();$('#query').focus()}
  }catch(e){notify(e.message)}
  finally{busy=false;submit.disabled=false;submit.innerHTML=icon('ArrowUp')}
}
function practice(d){
  const flash=page==='flash'
  if(!d.cards.length)return chooser()+`<div class="box pad"><h2>No cards yet</h2><p>This material has no usable sentences. Add a paragraph with definitions to practice, or read the source.</p>${button('go:notes','Read material','primary')}</div>`
  if(!session)return chooser()+`<section class="box center setup">
    <span class="tile ${flash?'c1':'c2'}">${icon(flash?'Layers':'ListChecks',28)}</span>
    <h2>${esc(d.title)}</h2><p>${count(d.cards.length,'card')} · ${due(d)} due now</p>
    <div class="inline wrap"><label>Questions<select id="length">${[...new Set([5,10,d.cards.length].filter(n=>n<=d.cards.length))].map(n=>`<option>${n}</option>`).join('')}</select></label>
    ${flash?'':'<label>Difficulty<select id="level"><option value="auto">Adaptive</option><option value="two">Two choices</option><option value="four">Up to four choices</option><option value="write">Written recall</option></select></label>'}</div>
    ${button('start:'+page,flash?'Review flashcards':'Start quiz','primary')}
    <small>${flash?'Try recalling the missing term before flipping each card.':'Adaptive mode moves from choices to written recall as individual concepts improve.'}</small></section>`
  const s=session, step=s.index, n=s.deck.length
  if(step>=n){
    const missed=s.results.filter(r=>!r.ok)
    return `<div class="box center setup">${icon('CircleCheck',38)}<h2>${n-missed.length} of ${n} ${flash?'recalled':'correct'}</h2>
      <p>${missed.length?'Review these concepts next':'All done. Your next review dates have been updated.'}</p>
      <div class="inline wrap">${missed.map(r=>button('cite:'+r.loc,esc(r.term),'chip')).join('')}</div>
      <div class="inline wrap">${missed.length?button('retry','Retry missed','primary'):button('go:plan','See study plan','primary')}${button('go:home','Dashboard','secondary')}</div></div>`
  }
  const c=s.deck[step]
  const result=s.results[step]
  return `<div class="row"><h3>${esc(d.title)}</h3>${button('go:'+page,'End session','link')}</div><section class="box pad test">
    <div class="row"><b>${flash?'Card':'Question'} ${step+1} of ${n}</b><span>${flash?'Recall':s.options.length?s.options.length+' choices':'Written recall'}</span></div>
    <span class="track"><span style="width:${100*s.results.length/n}%"></span></span>
    <h2>${esc(c.prompt)}</h2>
    ${flash?(s.flipped?`<div class="feedback"><h3>${esc(c.term)}</h3>${esc(c.fact)}${refs(d,[c.loc])}</div><div class="row">${button('grade:no','Review again','secondary')}${button('grade:yes','Got it','primary')}</div>`:button('flip',icon('RotateCw',17)+'Flip card','primary')):
     result?`<div class="feedback ${result.ok?'good':'bad'}"><h3>${result.ok?'Correct':'Review this one'}</h3>${result.ok?'':'Your answer was “'+esc(result.value)+'”. '}${esc(c.fact)}${refs(d,[c.loc])}</div>${button('next',step===n-1?'See results':'Next question','primary')}`:
     s.options.length?`<div class="answers">${s.options.map((o,i)=>button('answer:'+i,'<b>'+String.fromCharCode(65+i)+'</b>'+esc(o),'secondary')).join('')}</div>`:
     '<form id="written" class="inline"><input aria-label="Your answer" maxlength="100" required placeholder="Type the missing term"><button class="primary">Check</button></form>'}
    </section>`
}
function start(d,type,deck){
  const size=Number($('#length')?.value)||Math.min(10,due(d)||d.cards.length)
  const level=$('#level')?.value||'auto'
  page=type;session={deck:deck||queue(d).slice(0,size),index:0,results:[],level}
  current()
}
function current(){
  const s=session
  s.flipped=false
  if(s.index<s.deck.length)s.options=question(selected(),s.deck[s.index],s.level)
  render();window.scrollTo(0,0)
}
function respond(ok,value){
  const s=session, d=selected(), c=s.deck[s.index]
  if(!c||s.results[s.index])return
  d.stats[c.i]=grade(c.stat,ok)
  s.results.push({...c,ok,value})
  state.history.push({id:d.id, i:c.i, day:today(),ok,mode:page})
  save()
  if(page==='flash'){s.index++;current()}else render()
}
function planner(d){
  const days=plan(d,state.limit)
  return `<div class="row wrap">${chooser()}${button('edit:'+d.id,icon('CalendarDays',17)+(d.exam?'Exam on '+fmt(d.exam):'Set exam date'),'secondary')}</div>
   <div class="box pad"><div class="row"><h2>Revision schedule</h2>${glyph('settings','SlidersHorizontal','Daily card limit')}</div>
   <p>${!days.length?'Your exam date has passed. Set a new date to plan ahead.':!d.cards.length?'No cards available in this material.':`Up to ${state.limit} cards per day. Future sessions adjust after each review. ${d.exam?'Showing up to 31 days through your exam.':'Showing the coming week.'}`}</p>
   ${d.cards.length?days.map(({day,set},i)=>`<div class="dayrow"><b>${i===0?'Today':fmt(day,{weekday:'short',day:'numeric',month:'short'})}</b><div class="grow">${set.length?esc(set.map(c=>c.term).join(', ')):'No cards due'}<small>${count(set.length,'card')}</small></div>${!i&&set.length?button('scheduled','Review','primary'):''}</div>`).join(''):''}</div>`
}
function progress(d){
  const hist=state.history.filter(h=>h.id===d.id)
  const answered=cards(d).filter(c=>c.stat.n).sort((a,b)=>recall(a.stat)-recall(b.stat))
  return `${chooser()}<div class="stats">${[['Reviews',hist.length],['Correct or recalled',hist.length?Math.round(100*hist.filter(h=>h.ok).length/hist.length)+'%':'—'],['Learned',learned(d)+' / '+d.cards.length]].map(([text,n])=>`<div class="box pad"><small>${text}</small><h2>${n}</h2></div>`).join('')}</div>
   <div class="box pad"><div class="row wrap"><h2>Concepts to review</h2>${button('go:quiz','Take a quiz','primary')}</div>
   <p>${answered.length?'Lowest estimated recall first. Two consecutive correct reviews mark a card as learned.':'Your scores and suggested review dates will appear after practice.'}</p>
   ${answered.map(({term,stat,loc})=>`<div class="dayrow"><b class="grow">${esc(term)}<small>${stat.right} of ${stat.n} recalled</small></b><span>${stat.due<=today()?'Due now':fmt(stat.due)}</span>${glyph('cite:'+loc,'FileText','Show source')}</div>`).join('')}</div>`
}
function render(){
  nav()
  document.title=names[page]+' · EduPilot'
  const d=selected()
  const screen={home,library,notes,tutor,flash:practice,quiz:practice,progress,plan:planner}
  view.innerHTML=(transient?'<p role="alert">Browser storage is unavailable. This tab is temporary.</p>':'')+(d?screen[page](d):empty())
}
function materialModal(paste=false){
  panel('Add material',`<div class="switch">${button('file',icon('FileUp',16)+'Upload file',paste?'':'active')}${button('paste',icon('PencilLine',16)+'Paste text',paste?'active':'')}</div>
  <form id="importForm">
    ${paste?'<label>Notes or transcript<textarea rows="6" id="raw" minlength="25" maxlength="180000" placeholder="Paste text with definitions and examples…" required></textarea></label>':
    `<label class="drop">${icon('CloudUpload',29)}<strong id="filename">Choose a file or drop it here</strong><small>Text PDF, TXT or MD · Up to 4 MB</small><input id="file" type="file" accept=".pdf,.txt,.md" required></label>`}
    <label>Material title<input id="title" maxlength="75" placeholder="e.g. Computer Networks" required></label>
    <label>Material type<select id="kind"><option>Lecture notes</option><option>Past paper</option><option>Transcript</option><option>Syllabus</option><option>Reading</option></select></label>
    <label>Exam date (optional)<input id="exam" type="date" min="${today()}"></label>
    <small>EduPilot sends material to the server for processing. Extracted text and progress stay in this browser. Use non-sensitive study materials.</small>
    <div class="error" role="alert"></div><button class="primary">Create study set ${icon('ArrowRight',17)}</button></form>`)
}
async function submitMaterial(form){
  const file=$('#file')?.files[0], data=file||$('#raw')?.value
  const title=$('#title').value.trim(), kind=$('#kind').value, exam=$('#exam').value
  const btn=form.querySelector('button'), error=form.querySelector('.error')
  btn.disabled=true;btn.textContent='Reading material…'
  try{
    if(!title)throw Error('Enter a title.')
    if(file&&!/\.(pdf|txt|md)$/i.test(file.name))throw Error('Choose a PDF, TXT or MD file.')
    if(file?.size>4e6)throw Error('Please use a file up to 4 MB.')
    const format=file&&/\.pdf$/i.test(file.name)?'application/pdf':'text/plain'
    const result=await api('material',{method:'POST',headers:{'Content-Type':format},body:data})
    if(!form.isConnected||!modal.open)return
    const d={id:crypto.randomUUID(),title,kind,exam,color:state.docs.length%3,icon:'FileText',stats:{},...result}
    state.docs.unshift(d);go('notes',d.id)
    notify(d.cards.length?count(d.cards.length,'flashcard')+' created':'Material saved. No complete definitions found for cards.')
  }catch(e){error.textContent=e.message}
  finally{btn.disabled=false;btn.textContent='Create study set'}
}
function preferences(){
  panel('Workspace settings',`<form id="prefs">
    <label>Display name<input maxlength="30" id="name" placeholder="Student" value="${esc(state.name)}"></label>
    <label>Weekly goal (questions)<input required id="goal" type="number" min="1" max="500" value="${state.goal}"></label>
    <label>Daily cards per material<input required id="limit" type="number" min="1" max="30" value="${state.limit}"></label>
    <small>Study tools need no API key. On-device AI is ${canExplain?'available in AI tutor':'unavailable on this device'}. Gemini is ${cloud?'configured, with a separate study code':'off. No cloud API key is needed'}.</small>
    <small>Progress and extracted notes are saved on this device. Clearing site data removes them. Use one tab at a time.</small>
    <button class="primary">Save settings</button></form>`)
}
function edit(d){
  panel('Edit material',`<form id="editForm" data-id="${d.id}"><label>Title<input id="title" required maxlength="75" value="${esc(d.title)}"></label>
   <label>Exam date<input id="exam" type="date" value="${d.exam}"></label><button class="primary">Save material</button></form>`)
}
function search(){
  panel('Find a material','<input id="find" type="search" placeholder="Search titles and notes" aria-label="Search titles and notes"><div id="matches"></div>')
  $('#find').focus();matches()
}
function matches(){
  const q=normal($('#find').value)
  $('#matches').innerHTML=state.docs.filter(d=>normal(d.title).includes(q)||d.parts.some(p=>normal(p.text).includes(q))).map(d=>button('go:notes:'+d.id,small(d)+esc(d.title),'nav')).join('')||'<p>No matching material.</p>'
}
function showSource(d,i){
  panel('Source passage',`<article><small>${esc(d.title)} · Page ${d.parts[i].page} · Passage ${i+1}</small>${esc(d.parts[i].text)}</article>`)
}
function help(){
  panel('How to study',`<div class="help"><h3>Choose one source</h3><p>Try a sample, or add a text PDF, transcript, notes or a past paper. For useful cards, include definitions such as “A thread is a unit of execution.” Scans need OCR first.</p>
   <h3>Check an answer</h3><p>In AI tutor, ask about a term from the material. Open page references to verify the source. Search uses matching words. Optional on-device explanations can make mistakes.</p>
   <h3>Practice and plan</h3><p>Recall the missing term, then flip a card or take a quiz. Written answers need the same term. Misses come first next time. Set your exam date in Study plan and change your question goal in settings.</p>
   <h3>Protect your work</h3><p>Use one tab and browser. Keep your original files. The library is stored on this device without account sync.</p></div>`)
}
document.addEventListener('submit',event=>{
  event.preventDefault()
  const f=event.target
  if(f.id==='importForm')return submitMaterial(f)
  if(f.id==='align')return align(f)
  if(f.id==='askForm')return ask($('#query').value)
  if(f.id==='written'){
    const val=f.querySelector('input').value
    if(val.trim())respond(normal(val)===normal(session.deck[session.index].term),val)
    return
  }
  if(f.id==='prefs'){
    state.name=$('#name').value.trim()
    state.goal=Number($('#goal').value);state.limit=Number($('#limit').value)
  }
  if(f.id==='editForm'){
    const target=state.docs.find(d=>d.id===f.dataset.id)
    target.title=$('#title').value.trim()||target.title
    target.exam=$('#exam').value
  }
  save();modal.close();render()
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.id==='file'&&el.files[0]){
    $('#filename').textContent=el.files[0].name
    $('#title').value=el.files[0].name.replace(/\.[^.]+$/,'').slice(0,75)
  }
  if(el.id==='gemini'){
    $('#code').hidden=!el.checked
    if($('#useAI'))$('#useAI').disabled=el.checked
  }
  if(el.id==='source')go(page,el.value)
})
document.addEventListener('input',e=>{if(e.target.id==='find')matches()})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')menu(false)
  if(state&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!modal.open){e.preventDefault();search()}
})
$('#shade').onclick=()=>menu(false)
document.addEventListener('click',event=>{
  const control=event.target.closest('[data-do]')
  if(!control)return
  const [action,a,b]=control.dataset.do.split(':'),d=selected()
  const target=state.docs.find(x=>x.id===a)
  switch(action) {
    case 'go':go(a,b);break
    case 'close':modal.close();break
    case 'menu':menu(!document.body.classList.contains('open'));break
    case 'settings':preferences();break
    case 'search':search();break
    case 'help':help();break
    case 'edit':edit(target);break
    case 'add':case 'file':case 'paste':materialModal(action==='paste');break
    case 'remove':panel('Delete material?',`<p>“${esc(target.title)}” and its saved progress will be removed from this browser.</p><div class="row">${button('close','Cancel','secondary')}${button('delete:'+a,'Delete','danger')}</div>`);break
    case 'delete':
      state.docs=state.docs.filter(x=>x.id!==a);state.history=state.history.filter(h=>h.id!==a)
      state.active=selected()?.id||'';save();go('library');break
    case 'samples':{
      const missing=samples.filter(s=>!state.docs.some(x=>x.id===s.id))
      state.docs.push(...structuredClone(missing));save();go('library')
      notify(missing.length?'Sample materials restored':'All sample materials are already here.');break
    }
    case 'openpart':go('notes',a);$('#p'+b).focus();break
    case 'jump':$('#p'+a).focus();$('#p'+a).scrollIntoView({block:'center'});break
    case 'cite':showSource(d,Number(a));break
    case 'ask':$('#query').value='Explain '+d.cards[Number(a)].term;ask($('#query').value);break
    case 'clear':d.turns=[];save();render();break
    case 'start':if(b)state.active=b;save();start(selected(),a);break
    case 'scheduled':start(d,'flash',plan(d,state.limit)[0].set);break
    case 'retry':start(d,page,session.results.filter(r=>!r.ok).map(r=>cards(d)[r.i]));break
    case 'answer':{const v=session.options[Number(a)];respond(v===session.deck[session.index].term,v);break}
    case 'flip':session.flipped=true;render();break
    case 'grade':respond(a==='yes','');break
    case 'next':session.index++;current();break
  }
})
async function boot(){
  const [stored,seed,status,server]=await Promise.all([read().catch(()=>{transient=true}),fetch('/samples.json').then(r=>r.json()),available(),api('status').catch(()=>({}))])
  samples=seed;canExplain=status;cloud=Boolean(server.gemini)
  state=stored||{docs:structuredClone(seed),active:seed[0].id,history:[],goal:35,limit:6,name:''}
  render()
}
boot().catch(e=>{view.textContent='Could not open your workspace. Refresh the page or check that the server is running.';console.error(e)})
