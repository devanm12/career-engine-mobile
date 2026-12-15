/* Eonova phone app: Today, and a member's phone working out what the owner's PC does. Loaded in order by index.html; the files share one global scope. */
"use strict";
/* ---------- Today: suggestions, sessions, backlog (the rules of the PC's prep/plan.py; ranking in today.js) ---------- */
const PREP_T=["prep_aims","prep_tasks","prep_sessions","prep_goals","prep_reviews","prep_xp","prep_attempts","prep_library"];
let tMin=+LS.get("tmin",0)||null,tEnergy=LS.get("tenergy","medium"),openPrep=null,bTrack="";
let lastAt=0;
function stampNow(){const n=Math.max(Date.now(),lastAt+1);lastAt=n;return new Date(n).toISOString()}  /* in order, even within a millisecond */
const rid=p=>p+"-"+[...crypto.getRandomValues(new Uint8Array(6))].map(b=>b.toString(16).padStart(2,"0")).join("");
function prepRows(tbl){const m=new Map(Object.entries((D.prep||{})[tbl]||{}));
  for(const c of queue)if(c.kind==="prep"&&c.table===tbl)m.set(c.row.id,c.row);
  return [...m.values()].filter(r=>!r.deleted)}
function putRow(tbl,id,aim,track,data,deleted=false){
  queue.push({kind:"prep",table:tbl,target:id,row:{id,aim:aim||null,track:track||null,data,updated_at:stampNow(),deleted}});LS.set("queue",queue)}
function prepData(){const m=(D.meta||{}).prep;if(!m)return null;
  const st=Object.fromEntries(prepRows("prep_aims").map(r=>[r.id,r.data||{}]));
  const goals=Object.fromEntries(prepRows("prep_goals").filter(r=>r.id.startsWith("weekly:")).map(r=>[r.id.slice(7),r.data]));
  const aims=m.aims.map(a=>({...a,active:(st[a.id]||{}).active!==false,weekly:{...(a.weekly||{}),...(goals[a.id]||{})}}));
  const tasks=prepRows("prep_tasks").map(r=>({...r.data,id:r.id,aim:r.aim,track:r.track,updated_at:r.updated_at}));
  const since=Date.now()-60*864e5;
  const sessions=prepRows("prep_sessions").map(r=>({...r.data,id:r.id,aim:r.aim,track:r.track})).filter(s=>new Date(s.started_at||0)>=since);
  const days={};for(const r of prepRows("prep_goals")){if(r.id.startsWith("day:"))days[r.id.slice(4)]=r.data;else if(r.id==="weekdays")days.default=r.data}
  const pv=progView(),have=new Set(tasks.map(x=>x.item).filter(Boolean)),per={};
  const candidates=(m.candidates||[]).filter(c=>!isDone(pv,c.item)&&!have.has(c.item)&&(c.path||(per[c.track]=(per[c.track]||0)+1)<=3));
  const reviews=prepRows("prep_reviews").map(r=>({...r.data,id:r.id,aim:r.aim,track:r.track})).filter(r=>(r.status||"active")==="active");
  const path_next=((m.path||{}).lanes||[]).flatMap(l=>(l.stages[l.current]||{topics:[]}).topics);
  return {...m,aims,tasks,candidates,sessions,days,reviews,path_next,today:today()}}
/* ---------- a member's phone: what the owner's PC works out, worked out here (phone/progress.js, the PC's rules) ---------- */
const isMember=()=>D.role==="member";
let MM={k:null,v:null};
function memberMeta(){const S=D.shared||{},C=S.curriculum;if(!C||!S.prep||!S.study)return {};
  const k=`${D.loadedAt}|${queue.length}|${lastAt}|${today()}`;if(MM.k===k)return MM.v;
  const pv=progView(),rows=t=>prepRows(t).map(r=>({...r.data,id:r.id,aim:r.aim,track:r.track}));
  const tasks=rows("prep_tasks"),sessions=rows("prep_sessions"),attempts=rows("prep_attempts"),reviews=rows("prep_reviews");
  const inp={tracks:C.tracks,neetcode:C.neetcode,progress:pv,tasks,sessions,attempts,reviews,confidences:{}};
  const ev=Progress.evidence(inp),path=Progress.studyPath(C.path,ev),pathNext=Progress.pathNext(path),now=new Date(),td=today();
  const aim=(S.prep.aims||[]).find(a=>a.id==="software")||{},wk=(prepRows("prep_goals").find(r=>r.id==="weekly:software")||{}).data||{};
  const sess={};for(const [g,n] of Object.entries({...((aim.weekly||{}).sessions||{}),...(wk.sessions||{})}))sess[String(g).toLowerCase()]=+n||0;
  const goal=(prepRows("prep_goals").find(r=>r.id==="target:software")||{}).data||{};
  const target=Progress.targetPlan({target:{date:goal.date||null,hours:goal.hours||null},today:td,tracks:C.tracks,neetcode:C.neetcode,progress:pv,
    solved:attempts.filter(Progress.solvedAlone).map(a=>a.ref),path,sessions:sess,focus:null});
  if(target.set){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));const mon=d.getTime();
    target.logged_week=Progress.r1(sessions.filter(x=>{const t=Progress.stamp(x.started_at);return t!==null&&t>=mon&&t<=now.getTime()}).reduce((n,x)=>n+(parseInt(x.minutes||0,10)||0),0)/60)}
  const ym=td.slice(0,7),pm=+ym.slice(5,7)===1?`${+ym.slice(0,4)-1}-12`:`${ym.slice(0,4)}-${String(+ym.slice(5,7)-1).padStart(2,"0")}`;
  const rin={evidence:inp,sessions,reviews,attempts,status:[]};
  const report={this:Progress.monthReport(rin,ym,td,now),prev:Progress.monthReport(rin,pm,td,now),track_titles:Object.fromEntries(C.tracks.map(t=>[t.id,t.title]))};
  const stories=rows("prep_library").filter(x=>x.type==="story"&&!Lib.storyGaps(x).length).map(x=>x.created_at||"");
  const readiness=Progress.readiness({...inp,areas:C.areas,path:C.path,stories},now);
  const studyTracks=S.study.tracks.map(t=>{const items=t.topics.flatMap(x=>x.items),done=items.filter(i=>isDone(pv,i.item)).length;
    return {...t,done,total:items.length,pct:items.length?Math.round(100*done/items.length):0}});
  const cin={tracks:C.tracks,neetcode:C.neetcode,studyTracks:S.study.tracks,progress:pv,tasks,pathNext};
  MM={k,v:{...S,study:{...S.study,tracks:studyTracks},info:{...(S.info||{}),member:true},
    prep:{...S.prep,candidates:Progress.candidates(cin,6),train:Progress.trainPreview(cin,3),
          evidence:Object.values(ev).map(e=>({key:e.key,track:e.track,title:e.title,level:e.level,why:e.why})),path,firsts:{},target,report,
          readiness,weak:Progress.weakSpots({...inp,interviews:rows("prep_library").filter(x=>x.type==="interview"),demand:{}},now),offers:null,interview:null}}};
  return MM.v}
const dayPlus=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
function putReview(r){const d={...r};delete d.id;delete d.aim;delete d.track;putRow("prep_reviews",r.id,r.aim,r.track,d)}
function reviewDone(P,r,outcome,rec){/* the same as prep/memory.py review_done (a miss comes back once more today: Today.reviewAfter);
  a quiz's outcome follows from its answers */
  const plan=Today.reviewTest(r,today());rec=rec||{};
  if(plan.mode==="quiz"){const right=(rec.right||[]).map(Boolean);if(right.length!==plan.idx.length)throw new Error("Answer all of them first.");
    outcome=Today.quizOutcome(right.filter(Boolean).length,right.length);rec={mode:"quiz",idx:plan.idx,right}}
  const at=new Date().toISOString(),a=Today.reviewAfter(r,outcome,today()),q=((r.questions||[]).length||(r.quiz||[]).length)?{q:Today.reviewQuestion(r,today()),...rec}:{...rec},nr={...r,last_at:at,last_outcome:outcome,
    history:[...(r.history||[]),a.retry?{at,outcome,note:"",retry:true,...q}:{at,outcome,note:"",...(r.due?{due:r.due}:{}),...q}]};
  if(!a.retry){nr.fsrs=a.fsrs;nr.interval=a.days;nr.last_day=today();nr.due=dayPlus(a.days)}
  if(a.again)nr.again=a.again;else delete nr.again;
  delete nr.pending;
  putReview(nr);
  if(["problem","mistake"].includes(r.kind)&&outcome==="recalled"&&!a.retry)
    putRow("prep_attempts",rid("a"),r.aim,r.track,{title:r.title,ref:r.ref||r.id,topic:r.topic||"",kind:"problem",result:"alone",ai_level:0,minutes:0,errors:[],
      what_wrong:"",learned:"",session:null,source:{type:"review",ref:r.id},at});
  return {days:nr.interval||Today.INTERVALS[nr.step||0],again:!!a.again}}
const trackTitle=(P,id)=>{for(const a of P.aims)for(const x of a.tracks)if(x.id===id)return x.title;return id||""};
const dataOf=t=>{const d={...t};for(const k of ["id","aim","track","updated_at","effort","score","why"])delete d[k];return d};
function saveTask(t){putRow("prep_tasks",t.id,t.aim,t.track,dataOf(t));return t}
function addTask(b){const t={kind:"reading",minutes:30,difficulty:"medium",priority:"normal",status:"backlog",links:[],created_at:new Date().toISOString(),
  source:{type:"manual"},aim:"software",...b,id:rid("t")};t.title=String(t.title||"").trim().slice(0,200);if(!t.title)throw new Error("A task needs a title.");return saveTask(t)}
function fromCandidate(P,cid,status){const c=P.candidates.find(x=>x.id===cid);if(!c)throw new Error("That suggestion is no longer open.");
  const b={};for(const k of ["title","aim","track","topic","item","kind","minutes","difficulty","priority","links"])b[k]=c[k];
  return addTask({...b,status,source:{type:"topic",ref:c.item}})}
function openSessionP(P){return P.sessions.filter(s=>s.open).sort((a,b)=>(b.started_at||"").localeCompare(a.started_at||""))[0]||null}
function timerOf(s){const tm=LS.get("timer",null);return tm&&tm.id===s.id?tm:{id:s.id,pausedMs:0,pausedAt:null}}
const elapsed=s=>{const tm=timerOf(s);return (tm.pausedAt||Date.now())-Date.parse(s.started_at)-(tm.pausedMs||0)};
const mmss=ms=>{const x=Math.max(0,Math.floor(ms/1000));return Math.floor(x/60)+":"+String(x%60).padStart(2,"0")};
function startTask(P,id){const t=id.startsWith("c:")?fromCandidate(P,id,"in progress"):saveTask({...P.tasks.find(x=>x.id===id),status:"in progress"});
  const s={task:t.id,title:t.title,started_at:new Date().toISOString(),planned:t.minutes,open:true};
  const sid=rid("s");putRow("prep_sessions",sid,t.aim,t.track,s);LS.set("timer",{id:sid,pausedMs:0,pausedAt:null});return t}
function closeSession(P,s,b){/* the same checks and follow-ups as plan.py's _close */
  if(!(b.minutes>=1&&b.minutes<=600))throw new Error("Minutes must be between 1 and 600.");
  const row={...s,minutes:b.minutes,outcome:b.outcome,ai_level:b.ai_level,ai_note:"",notes:String(b.notes||"").slice(0,5000),
    interrupted:!!b.interrupted,interruption:String(b.interruption||"").slice(0,300),ended_at:new Date().toISOString(),open:false};
  if(row.timer===undefined)row.timer=true;
  if(b.alone_minutes!=null){if(!(b.alone_minutes>=0&&b.alone_minutes<=600))throw new Error("Minutes tried alone must be between 0 and 600.");row.alone_minutes=Math.round(b.alone_minutes)}
  if(b.recall)row.recall=b.recall;
  const {id,aim,track}=row;delete row.id;delete row.aim;delete row.track;putRow("prep_sessions",id,aim,track,row);
  const t=s.task&&P.tasks.find(x=>x.id===s.task);
  if(t){if(b.outcome==="done"){saveTask({...t,status:"done",done_at:t.done_at||new Date().toISOString()});
      if(t.item)queue.push({kind:"study",target:t.item,field:"status",value:"done",at:new Date().toISOString()});
      const ref=t.item||t.id;
      if(["reading","watching"].includes(t.kind)&&!P.reviews.some(r=>r.ref===ref))   /* design doc 11: concepts come back */
        putReview({id:rid("r"),aim:t.aim,track:t.track,kind:"concept",title:t.title,ref,topic:t.topic?t.track+"/"+t.topic:"",notes:b.recall?"What you wrote from memory right after:\n"+b.recall:"",step:0,status:"active",
          prompt:"Explain it in a few sentences without notes: what it is, when you'd use it, one trade-off.",created_at:new Date().toISOString(),due:dayPlus(1),history:[]});
      if(b.ai_level>=2)addTask({title:("Redo without AI: "+t.title).slice(0,200),aim:t.aim,track:t.track,topic:t.topic||"",kind:t.kind||"coding",
        difficulty:t.difficulty||"medium",minutes:t.minutes||30,links:t.links||[],status:"follow-up",
        description:"Explain it and reproduce the important part without help; note the edge cases and complexity.",source:{type:"verify",ref:t.id}})}
    else saveTask({...t,status:"ready"})}
  LS.del("timer")}
function prepDone(msg){LS.set("queue",queue);if(msg)toast(msg);render();flush().then(render).catch(()=>{})}
function prepAct(fn,msg){try{fn();prepDone(msg)}catch(e){toast(e.message)}}

/* try first, then help (the PC's sessionLinksHtml): a coding task's solution and lesson videos open after
   Today.TRY_FIRST minutes, or now if you choose; the first time you open one is how long you tried alone */
function sessionLinksP(P,s){const t=s.task&&P.tasks.find(x=>x.id===s.task),ls=mobileLinks(t&&t.links).slice(0,3);if(!ls.length)return "";
  const tm=timerOf(s),open=tm.peek||elapsed(s)>=Today.TRY_FIRST*60000;
  return `<div class="meta" style="font-size:13.5px;margin:-4px 0 8px;overflow-wrap:anywhere">${ls.map(([n,u])=>!Today.isHelpLink(t,[n,u])||open
    ?`<a href="${esc(u)}" target="_blank" rel="noopener" ${Today.isHelpLink(t,[n,u])?'data-help="1"':""}>${esc(n)}</a>`
    :`<button class="btn sm" data-peek="1">${esc(n)}: stuck? Show it</button>`).join(" · ")}
    ${!open&&ls.some(l=>Today.isHelpLink(t,l))?`<div class="locked" style="margin-top:4px">The solution opens after ${Today.TRY_FIRST} min of trying.</div>`:""}</div>`}
function helpOpenedP(s){const tm=timerOf(s);if(tm.helpAt==null){tm.helpAt=Math.max(0,Math.floor(elapsed(s)/60000));LS.set("timer",tm)}}
function pickCard(P,kind,label,x){if(!x)return "";
  return `<div class="card pick ${kind}" data-pick="${kind}"><div class="k">${label}</div><h3>${esc(x.title)}</h3>
    <div class="tags"><span class="tag">${esc(trackTitle(P,x.track))}</span><span class="tag">${esc(x.kind)}</span><span class="tag">${x.minutes||30} min</span>${x.priority==="high"?'<span class="tag warn">high</span>':""}</div>
    <div class="why">${esc(x.why)}</div>${(()=>{const ls=mobileLinks(x.links).slice(0,3);return ls.length?`<div class="meta" style="font-size:13.5px;margin:-4px 0 10px;overflow-wrap:anywhere">${ls.map(([n,u])=>Today.isHelpLink(x,[n,u])?`<span class="locked">${esc(n)} (after you try)</span>`:`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(" · ")}</div>`:""})()}
    <div class="acts"><button class="btn ${kind==="main"?"primary":""}" data-start="${esc(x.id)}">Start</button>${x.candidate?"":`<button class="btn" data-defer="${esc(x.id)}">Not today</button>`}</div></div>`}
function sessionCardP(P,open){return open?`<div class="card" id="tSession"><div class="lbl">Working on</div><h3>${esc(open.title)}</h3>${sessionLinksP(P,open)}<div class="clock" id="tClock">${mmss(elapsed(open))}</div>
    <div class="acts" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="tPause">${timerOf(open).pausedAt?"Resume":"Pause"}</button><button class="btn primary" id="tFinish">Finish</button><button class="btn" id="tDrop">Discard</button></div></div>`:""}
function marksCardP(P){const mk=P.reviews.filter(x=>x.marked&&!x.marked.seen),pend=P.reviews.filter(x=>x.pending);if(!mk.length&&!pend.length)return "";
    return `<div class="card" id="tMarks">${mk.length?`<h3>Marks are in · ${mk.length}</h3>${mk.map(x=>{const m=x.marked,got=new Set(m.got||[]);
      return `<div class="mark"><div style="font-weight:600">${esc(x.title)}</div><div class="meta">${got.size} of ${m.of||0} key points · ${esc((P.review_outcomes||{})[m.outcome]||"")}</div>
        <p class="meta" style="margin:6px 0 4px">${esc(m.q||"")}</p><ul class="mpts">${(m.points||[]).map((t,k)=>`<li class="${got.has(k)?"ok":"bad"}"><span aria-hidden="true">${got.has(k)?"✓":"✗"}</span> ${esc(t)}</li>`).join("")}</ul>
        ${m.feedback?`<p class="meta" style="margin:4px 0 0">${esc(m.feedback)}</p>`:""}<button class="btn sm" data-markseen="${esc(x.id)}" style="margin-top:8px">OK</button></div>`}).join("")}`:""}
      ${pend.length?`<h3${mk.length?' style="margin-top:14px"':""}>Waiting for the PC to mark · ${pend.length}</h3>${pend.map(x=>`<div class="note"><span class="t">${esc(x.title)}</span><button class="btn sm" data-selfmark="${esc(x.id)}">Tick it yourself</button></div>`).join("")}`:""}</div>`}
function reviewsCardP(P){const due=Today.dueList(P.reviews,today());if(!due.length)return "";
    return `<div class="card" id="tReviews"><h3>Reviews due · ${due.length}</h3>${due.slice(0,6).map(x=>`<div class="note"><span class="tag">${esc(x.kind)}</span>${x.again===today()?'<span class="tag warn">again</span>':""}<span class="t">${esc(x.title)}</span><button class="btn sm" data-review="${esc(x.id)}">Review</button></div>`).join("")}</div>`}
function todayHtml(){const P=prepData();
  if(!P)return loading&&!D.loadedAt?skeletonHtml("card",4):`<div class="empty"><b>Nothing to plan yet</b>${isMember()?"Pull down to refresh: the study plan loads from the cloud.":"Today arrives with your PC's next sync."}</div>`;
  const now=new Date();if(!tMin)tMin=Today.dayMinutes(P,now)||30;
  const r=Today.rank(P,tMin,tEnergy,now),w=r.week,open=openSessionP(P),day=(P.days||{})[today()];
  const h=m=>m>=60?`${Math.floor(m/60)} h${m%60?` ${m%60} min`:""}`:`${m} min`;
  if(calmToday())return calmTodayHtml(P,r,w,open,day,h);   /* members: the calm Today (app-onboard.js) */
  return `${heroCardP()}${jsTodayP()}<div class="week"><b>This week</b><span class="meta">${w.sessions} session${w.sessions===1?"":"s"} · ${h(w.minutes)}${w.minutes_goal&&w.minutes_goal[1]?` of ${w.minutes_goal[0]/60}–${w.minutes_goal[1]/60} h`:""}</span>
    ${Object.entries(w.groups).map(([g,v])=>`<span class="tag ${v.done>=v.goal?"ok":""}">${esc(g)} ${v.done} of ${v.goal}</span>`).join("")}${(D.meta.prep||{}).report?`<button class="btn sm" id="tMonth" style="margin-left:auto">This month</button>`:""}</div>
  ${(()=>{const b=(D.meta.prep||{}).interview;return Today.interviewPrepHtml(b,esc)})()}${targetCardP()}${sessionCardP(P,open)}
  <div class="card"><div class="lbl">Time you have (minutes)</div><div class="seg" role="group" aria-label="Time you have">${[15,20,30,45,60,90].map(m=>`<button data-tmin="${m}" class="${m===tMin?"on":""}" aria-pressed="${m===tMin}">${m}</button>`).join("")}</div>
    <div class="lbl">Energy</div><div class="seg" role="group" aria-label="Energy">${["low","medium","high"].map(e=>`<button data-energy="${e}" class="${e===tEnergy?"on":""}" aria-pressed="${e===tEnergy}">${e[0].toUpperCase()+e.slice(1)}</button>`).join("")}</div>
    <div class="lbl">Today is</div><div class="seg" role="group" aria-label="What kind of day">${Object.entries(P.day_types).map(([k,m])=>`<button data-day="${k}" class="${(day||{}).type===k?"on":""}" aria-pressed="${(day||{}).type===k}">${k[0].toUpperCase()+k.slice(1)}${m?` · ${m}`:""}</button>`).join("")}</div></div>
  ${r.rest?`<div class="card"><b>Rest day.</b> <span class="meta">Nothing is needed today. The lighter task is there if you feel like it.</span></div>`:""}
  ${r.none?`<div class="card"><span class="meta">${esc(r.none.why)}</span></div>`:""}
  ${marksCardP(P)}
  ${reviewsCardP(P)}${quickCardP()}
  ${r.rest?"":pickCard(P,"main","Main",r.main)}${pickCard(P,"lighter","Lighter",r.lighter)}${r.rest?"":pickCard(P,"challenge","Challenge (optional)",r.challenge)}
  ${!r.main&&!r.lighter&&!r.none&&!r.rest?`<div class="empty"><b>Nothing to suggest</b>${isMember()?"Add a task, or start an item in Study.":"Add a task, or let your PC sync the roadmap."}</div>`:""}
  <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px"><button class="btn" style="flex:1 1 auto" id="tAdd">Add a task</button><button class="btn" style="flex:1 1 auto" id="tLog">Log time</button><button class="btn" style="flex:1 1 auto" id="tBacklog">Backlog</button></div>`}
function finishSheet(P){const s=openPrep.session?P.sessions.find(x=>x.id===openPrep.session):null,log=!s;
  const mins=s?Math.max(1,Math.round(elapsed(s)/60000)):30,open=P.tasks.filter(t=>!["done","rejected"].includes(t.status));
  return `<div class="sheet" id="sheet" role="dialog" aria-label="${log?"Log time":"Finish"}"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button><h1 style="font-size:17px">${log?"Log time":"Finish"}</h1></div></header>
  <main><form id="finForm">${s?`<h2 style="margin:0 0 12px;font-size:18px">${esc(s.title)}</h2>`:`<label class="field"><span>What you worked on</span><select class="in" id="fTask"><option value="">Something not in the backlog…</option>${open.map(t=>`<option value="${esc(t.id)}">${esc(t.title)}</option>`).join("")}</select></label>
    <label class="field" id="fNew"><span>Title</span><input class="in" id="fTitle" maxlength="200"></label>
    <label class="field" id="fTr"><span>Track</span><select class="in" id="fTrack">${P.aims[0].tracks.map(x=>`<option value="${x.id}">${esc(x.title)}</option>`).join("")}</select></label>`}
    <label class="field"><span>Minutes</span><input class="in" id="fMin" type="number" inputmode="numeric" min="1" max="600" required value="${mins}"></label>
    <div class="lbl">How it went</div><div class="seg" role="group" aria-label="Outcome">${[["done","Done"],["partial","Partly"],["stuck","Stuck"],["stopped","Stopped"]].map(([k,l],i)=>`<button type="button" data-out="${k}" class="${i?"":"on"}" aria-pressed="${!i}">${l}</button>`).join("")}</div>
    <div class="lbl">AI help</div><div class="seg" role="group" aria-label="AI help">${Object.entries(P.ai_levels).map(([k,l])=>`<button type="button" data-ai="${k}" class="${k==="0"?"on":""}" aria-pressed="${k==="0"}">${k} · ${esc(l)}</button>`).join("")}</div>
    <p class="meta" style="font-size:13px">2 or 3 adds a "Redo without AI" task, to check later that you can do it alone.</p>
    ${(()=>{const t=s&&s.task&&P.tasks.find(x=>x.id===s.task);if(!t)return "";
      if(["coding","building"].includes(t.kind)){const h=timerOf(s).helpAt;return `<label class="field"><span>Minutes you tried alone before a solution or video</span><input class="in" id="fAlone" type="number" inputmode="numeric" min="0" max="600" value="${h!=null?h:mins}"></label>
        <p class="meta" style="font-size:13px;margin-top:-4px">Trying first, even wrongly, helps the answer stick.</p>`}
      if(["reading","watching"].includes(t.kind))return `<label class="field"><span>From memory, before you look back: what was it about? (optional)</span><textarea class="in" id="fRecall" rows="3" maxlength="2000" placeholder="What it is, when you'd use it, one thing that surprised you"></textarea></label>
        <p class="meta" style="font-size:13px;margin-top:-4px">Watching feels like knowing; a short try shows what stuck. It comes back with tomorrow's review.</p>`;return ""})()}
    <label class="field"><span>Notes</span><textarea class="in" id="fNotes" rows="3" maxlength="5000" placeholder="What you learned, what to look at again"></textarea></label>
    <label style="display:flex;gap:10px;align-items:center;margin:4px 0 8px"><input type="checkbox" class="check" id="fInt"> I was interrupted</label>
    <input class="in hide" id="fIntWhy" aria-label="What interrupted you" maxlength="300" placeholder="What interrupted you (optional)">
    <button class="btn primary block" style="margin-top:14px">Save</button></form></main></div>`}
function addSheet(P){return `<div class="sheet" id="sheet" role="dialog" aria-label="Add a task"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button><h1 style="font-size:17px">Add a task</h1></div></header>
  <main><form id="taskForm"><label class="field"><span>Title</span><input class="in" id="kTitle" required maxlength="200"></label>
    <label class="field"><span>Track</span><select class="in" id="kTrack">${P.aims[0].tracks.map(x=>`<option value="${x.id}">${esc(x.title)}</option>`).join("")}</select></label>
    <div style="display:flex;gap:8px"><label class="field" style="flex:1"><span>Type</span><select class="in" id="kKind">${P.kinds.map(k=>`<option ${k==="reading"?"selected":""}>${k}</option>`).join("")}</select></label>
      <label class="field" style="flex:1"><span>Minutes</span><input class="in" id="kMin" type="number" inputmode="numeric" min="5" max="600" value="30"></label></div>
    <div style="display:flex;gap:8px"><label class="field" style="flex:1"><span>Difficulty</span><select class="in" id="kDiff">${P.difficulties.map(k=>`<option ${k==="medium"?"selected":""}>${k}</option>`).join("")}</select></label>
      <label class="field" style="flex:1"><span>Priority</span><select class="in" id="kPri">${P.priorities.map(k=>`<option ${k==="normal"?"selected":""}>${k}</option>`).join("")}</select></label></div>
    <label class="field"><span>Link (optional)</span><input class="in" id="kLink" type="url" inputmode="url" placeholder="https://"></label>
    <button class="btn primary block">Add</button></form></main></div>`}
function backlogSheet(P){const OPEN=["inbox","backlog","ready","in progress","deferred","follow-up"],pri=["high","normal","low"];
  const rows=P.tasks.filter(t=>OPEN.includes(t.status)&&(!bTrack||t.track===bTrack)).sort((a,b)=>pri.indexOf(a.priority)-pri.indexOf(b.priority)||(a.created_at||"").localeCompare(b.created_at||""));
  return `<div class="sheet" id="sheet" role="dialog" aria-label="Backlog"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button><h1 style="font-size:17px">Backlog</h1></div></header>
  <main><select class="in" id="bTrack" aria-label="Track" style="margin-bottom:10px"><option value="">All tracks</option>${P.aims[0].tracks.map(x=>`<option value="${x.id}" ${x.id===bTrack?"selected":""}>${esc(x.title)}</option>`).join("")}</select>
    ${rows.length?rows.map(t=>`<div class="row2" data-tid="${esc(t.id)}"><div class="grow"><div style="font-weight:600">${esc(t.title)}</div><div class="meta" style="font-size:12.5px">${esc(trackTitle(P,t.track))} · ${t.minutes||30} min · ${esc(t.status)}${t.status==="deferred"&&t.deferred_until?" until "+esc(fmtDate(t.deferred_until)):""}</div></div>
      <button class="btn sm" data-start="${esc(t.id)}">Start</button><button class="btn sm" data-defer="${esc(t.id)}" aria-label="Defer a day">+1 d</button><button class="btn sm" data-reject="${esc(t.id)}" aria-label="Not relevant">✕</button></div>`).join("")
      :`<div class="empty"><b>No open tasks</b>Add one, or start a suggestion on Today.</div>`}</main></div>`}
/* a review's test (Today.reviewTest, as on the PC): a quick quiz marked here, an open question whose model answer you
   reveal and compare (three buttons), or, with no model answer, the five outcomes */
function quizItemP(r,i,x){const ord=Today.optionOrder((x.o||[]).length,r.id+":"+i);
  return `<div class="card qz" data-qi="${i}"><p style="margin:0 0 10px;font-size:15.5px">${esc(x.q)}</p>${x.f?Fig.render(x.f):""}${x.o?`<div class="qzo" role="group" aria-label="Choices">${ord.map(k=>`<button type="button" class="btn block" data-opt="${k}" aria-pressed="false">${esc(x.o[k])}</button>`).join("")}</div>`
    :`<input class="in qzt" maxlength="200" placeholder="Type the answer" aria-label="Your answer" autocomplete="off" autocapitalize="off">`}<div class="qzr meta"></div></div>`}
function reviewSheet(P){const r=P.reviews.find(x=>x.id===openPrep.review);if(!r)return "";const plan=Today.reviewTest(r,today()),testN=`Test ${Math.min((r.history||[]).filter(h=>!h.retry).length+1,99)}`;
  if(plan.mode==="quiz"||plan.points.length)return `<div class="sheet" id="sheet" role="dialog" aria-label="Review"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button><h1 style="font-size:17px">Review</h1></div></header>
  <main><h2 style="margin:0 0 6px;font-size:19px;line-height:1.3">${esc(r.title)}</h2><p class="meta" style="margin:0 0 12px">${testN} · ${plan.mode==="quiz"?"a quick quiz, marked for you":"answer from memory, then tick the points you got"}</p>
    ${plan.mode==="quiz"?plan.idx.map(i=>quizItemP(r,i,r.quiz[i])).join("")+`<div id="rvAct"><button class="btn primary block" id="qzCheck">Check answers</button></div>`
      :r.pending?`<div class="card"><p style="margin:0;font-size:16px">${esc(r.pending.q)}</p></div><div class="lbl">Your answer</div><div class="card" style="white-space:pre-wrap">${esc(r.pending.answer)}</div><div id="rvRes"></div>`
      :`<div class="card"><p style="margin:0;font-size:16px">${esc(plan.q)}</p></div>
        <textarea class="in" id="rvAns" rows="4" maxlength="2000" placeholder="${isMember()?"Type your answer (optional), then tick the points you got":"Type your answer to have the PC's AI mark it (optional)"}" aria-label="Your answer" style="margin-bottom:10px"></textarea>
        <div id="rvAct">${isMember()?"":`<button class="btn block" id="rvSend" style="margin-bottom:8px">Send to the PC for marking</button>`}<button class="btn primary block" id="rvShow">Tick the key points now</button></div><div id="rvRes"></div>`}</main></div>`;
  return `<div class="sheet" id="sheet" role="dialog" aria-label="Review"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button><h1 style="font-size:17px">Review</h1></div></header>
  <main><h2 style="margin:0 0 6px;font-size:19px;line-height:1.3">${esc(r.title)}</h2><p class="meta" style="margin:0 0 12px">${esc(r.kind)}</p>
    <div class="card"><p style="margin:0;font-size:16px">${esc(Today.reviewQuestion(r,today()))}</p>${(r.questions||[]).length>1?`<p class="meta" style="margin:6px 0 0">Test ${Math.min((r.history||[]).filter(h=>!h.retry).length+1,99)} · a different question each time</p>`:""}</div>
    ${r.notes?`<details class="card"><summary class="meta">${r.kind==="mistake"?"Your earlier notes (try first, then look)":"Your notes"}</summary><p style="white-space:pre-wrap;margin:8px 0 0">${esc(r.notes)}</p></details>`:""}
    <div class="lbl">How did it go?</div>${Object.entries(P.review_outcomes||{}).map(([k,l])=>`<button class="btn block" style="margin-bottom:8px;text-align:left" data-rvout="${k}">${esc(l)}</button>`).join("")}</main></div>`}
/* topic quizzes and the quick quiz (prep/pools.py; today.js poolPick, dailyPick): questions from pools.json, shipped
   with the app (practice questions, nothing of yours), so they work offline; results are saved as practice attempts */
let POOLS=null;
function loadPools(){return POOLS||(POOLS=fetch("pools.json").then(r=>r.ok?r.json():{}).then(d=>d.pools||{}).catch(()=>{POOLS=null;return {}}))}
const poolMeta=()=>((D.meta||{}).prep||{}).pools||{};
const poolTopics=()=>new Set(poolMeta().topics||[]);
function quickDoneP(){const loc=iso=>{const d=new Date(iso);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
  const a=pAttempts().filter(x=>(x.source||{}).type==="quick quiz"&&x.at&&loc(x.at)===today()&&x.quiz);
  return a.length?{right:a.reduce((n,x)=>n+(x.quiz.right||[]).filter(Boolean).length,0),total:a.reduce((n,x)=>n+(x.quiz.right||[]).length,0)}:null}
/* plan to a target date (prep/target.py works it out on the PC; it comes here with the meta). Changing the date here
   saves the synced setting at once; the weeks are worked out again at the PC's next sync */
const hrsP=h=>`${Math.round(h*10)/10} h`,hrsRP=h=>`${Math.round(h)} h`;
function targetRowP(){const r=prepRows("prep_goals").find(x=>x.id==="target:software");return r?(r.data||{}):null}
function targetCardP(){const t=(D.meta.prep||{}).target;if(!t)return "";const row=targetRowP(),stale=row&&((row.date||null)!==(t.set?t.date:null)||(row.date&&+row.hours!==+t.hours));
  if(stale)return `<div class="card" id="tTarget"><h3>Target${row.date?": "+esc(fmtDate(row.date)):""}</h3><p class="meta" style="margin:0 0 8px">${row.date?`Saved: ${hrsP(+row.hours)} a week. ${isMember()?"":" The weeks are worked out at your PC's next sync."}`:isMember()?"Cleared.":"Cleared. It goes from your PC at its next sync."}</p><button class="btn" id="tTargetSet">Change</button></div>`;
  if(!t.set)return `<div class="card" id="tTarget"><h3>Target date</h3><p class="meta" style="margin:0 0 8px">Preparing for a date? Set it with the hours you can give a week, and the rest of your path is spread over the weeks left.</p><button class="btn" id="tTargetSet">Set a target</button></div>`;
  if(t.status==="passed")return `<div class="card" id="tTarget"><h3>Target: ${esc(fmtDate(t.date))}</h3><p class="meta" style="margin:0 0 8px">The date has passed. Set a new one if you're preparing for another round.</p><button class="btn" id="tTargetSet">Change</button></div>`;
  const wk=(t.weeks||[]).filter(w=>!w.after_target)[0]||{topics:[]};
  return `<div class="card" id="tTarget"><h3>Target: ${esc(fmtDate(t.date))} <span class="meta" style="font-weight:400">· ${t.weeks_left} week${t.weeks_left===1?"":"s"} left</span></h3>
    <p style="margin:0 0 8px">${t.fits?`<span class="tag ok">On track</span> About ${hrsRP(t.need)} of the path left, ${hrsRP(t.have)} before the date.`
      :`<span class="tag warn">Behind</span> The path left needs about ${hrsRP(t.need)}; you have about ${hrsRP(t.have)}. To fit: ${t.drop.length?`skip the ${t.drop.length} optional topic${t.drop.length===1?"":"s"}${t.drop_fits?"":" (not enough alone)"}, `:""}about ${t.hours_needed} h a week, or move the date to ${esc(fmtDate(t.date_needed))}.`}</p>
    <div class="lbl">This week · ${hrsP(t.logged_week||0)} logged of ${hrsP(wk.hours||0)}</div>
    <p style="margin:4px 0 8px">${wk.topics.map(x=>`${esc(x.title)} <span class="meta">${hrsP(x.hours)}${x.for?" · for "+esc(x.for):""}</span>`).join(" · ")||'<span class="meta">Nothing new: catch up on reviews.</span>'}</p>
    <button class="btn sm" id="tTargetSet">Change</button></div>`}
function monthSheet(){const rep=(D.meta.prep||{}).report;
  return `<div class="sheet" id="sheet" role="dialog" aria-label="This month"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button><h1 style="font-size:17px">${esc(rep.this.label)}</h1></div></header>
  <main>${Today.monthReportHtml(rep,esc)}<p class="meta" style="margin-top:12px">${isMember()?"Worked out on this phone from your records.":"As of your PC's last sync."}</p></main></div>`}
function targetSheet(){const row=targetRowP(),t=(D.meta.prep||{}).target||{},cur=row||{date:t.set?t.date:"",hours:t.hours},min=new Date(Date.now()+864e5).toISOString().slice(0,10);
  return `<div class="sheet" id="sheet" role="dialog" aria-label="Target date"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button><h1 style="font-size:17px">Target date</h1></div></header>
  <main><form id="tgForm"><label class="field"><span>When interviews start</span><input class="in" id="tgDate" type="date" min="${min}" value="${esc(cur.date||"")}" required></label>
    <label class="field"><span>Hours a week</span><input class="in" id="tgHours" type="number" inputmode="decimal" min="1" max="80" step="0.5" value="${esc(cur.hours||10)}" required></label>
    <p class="meta">About 15% of that is kept for reviews and quizzes; the rest goes to new topics, in study-path order.</p>
    <button class="btn primary block">Save</button>${cur.date?`<button type="button" class="btn block" id="tgClear" style="margin-top:8px">Clear the target</button>`:""}</form></main></div>`}
function quickCardP(){if(!(poolMeta().daily_topics||[]).length)return "";const d=quickDoneP();
  return `<div class="card" id="tQuickCard"><h3>Quick quiz</h3>${d?`<p class="meta" style="margin:0">Done today: ${d.right} of ${d.total} right. A new set tomorrow.</p>`
    :`<p class="meta" style="margin:0 0 8px">3 new questions from your weak spots, about 2 minutes. Skipping it costs nothing.</p><button class="btn primary block" id="tQuick">Start</button>`}</div>`}
const topicTitleP=k=>{for(const t of ((D.meta||{}).study||{}).tracks||[])for(const top of t.topics||[])if(top.key===k)return top.title;return k};
async function startPool(topic,title){const pool=(await loadPools())[topic];if(!pool||!pool.length){toast("No practice questions for this topic yet.");return}
  const by=Object.fromEntries(pool.map(x=>[x.id,x])),ids=Today.poolPick(pool,pAttempts(),topic,poolMeta().quiz_n||10);
  openTrack=null;openPrepSheet({kind:"pool",source:"topic quiz",title:"Quiz: "+(title||topicTitleP(topic)),sub:`${ids.length} of ${pool.length} · new ones first, then the ones you got wrong`,qs:ids.map(i=>({...by[i],topic}))})}
async function startQuick(){const m=poolMeta(),pools=await loadPools(),picks=Today.dailyPick(pools,pAttempts(),m.daily_topics||[],today(),m.daily_n||3);
  if(!picks.length){toast("No practice questions yet for your topics.");return}
  const qs=picks.map(([t,i])=>({...pools[t].find(x=>x.id===i),topic:t,title:topicTitleP(t)}));
  openPrepSheet({kind:"pool",source:"quick quiz",title:"Quick quiz",sub:`${qs.length} questions from ${new Set(qs.map(x=>x.topic)).size} topics`,qs})}
function poolSheet(){const o=openPrep,r={id:"pool:"+o.source+":"+today()};
  return `<div class="sheet" id="sheet" role="dialog" aria-label="${esc(o.title)}"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button><h1 style="font-size:17px">${esc(o.title)}</h1></div></header>
  <main><p class="meta" style="margin:0 0 12px">${esc(o.sub)}</p>${o.qs.map((x,i)=>(o.source==="quick quiz"?`<div class="lbl">${esc(x.title)}</div>`:"")+quizItemP(r,i,x)).join("")}
    <div id="pqAct"><button class="btn primary block" id="pqCheck">Check answers</button></div></main></div>`}
function bindPoolSheet(){const o=openPrep,sh=$("sheet");
  sh.querySelectorAll(".qzo").forEach(g=>g.onclick=e=>{const b=e.target.closest("[data-opt]");if(!b||b.disabled)return;g.querySelectorAll("[data-opt]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))});
  $("pqCheck").onclick=()=>{const right=[];
    for(let i=0;i<o.qs.length;i++){const x=o.qs[i],el=sh.querySelector(`.qz[data-qi="${i}"]`);
      if(x.o){const b=el.querySelector('[aria-pressed="true"]');if(!b){toast("Answer all of them first (a guess is fine).");return}right.push(b.dataset.opt==="0")}
      else{const v=el.querySelector(".qzt").value;if(!v.trim()){toast("Answer all of them first (a guess is fine).");return}right.push(Today.titaOk(v,x.a))}}
    o.qs.forEach((x,k)=>{const el=sh.querySelector(`.qz[data-qi="${k}"]`);el.querySelectorAll("button,input").forEach(c=>c.disabled=true);
      if(x.o)el.querySelectorAll("[data-opt]").forEach(b=>{if(b.dataset.opt==="0")b.classList.add("right");else if(b.getAttribute("aria-pressed")==="true")b.classList.add("wrong")});
      el.querySelector(".qzr").innerHTML=(right[k]?`<b class="ok">Right.</b>`:`<b class="bad">Not quite.</b>${x.a?` Answer: ${esc(x.a[0])}.`:""}`)+(x.w?` ${esc(x.w)}`:"")});
    const by={};o.qs.forEach((x,k)=>{(by[x.topic]=by[x.topic]||[]).push([x.id,right[k]])});
    const share=poolMeta().pass_share||0.8,at=new Date().toISOString();
    for(const [t,rows] of Object.entries(by)){const n=rows.filter(r=>r[1]).length;
      putRow("prep_attempts",rid("a"),"software",t.split("/")[0],{title:(o.source==="quick quiz"?"Quick quiz: ":"Topic quiz: ")+topicTitleP(t),ref:"tq:"+t,topic:t,kind:"exercise",
        result:n>=share*rows.length?"alone":"hints",ai_level:0,minutes:0,errors:[],what_wrong:"",learned:"",alone_minutes:null,session:null,source:{type:o.source},
        quiz:{ids:rows.map(r=>r[0]),right:rows.map(r=>r[1])},at})}
    const n=right.filter(Boolean).length;
    $("pqAct").innerHTML=`<p class="meta" style="margin:4px 0 10px">${n} of ${right.length} right · saved as practice${n<right.length?"; the ones you missed come back in a later quiz":""}</p><button class="btn primary block" id="pqDone">Done</button>`;
    $("pqDone").onclick=()=>{openPrep=null;if(history.state&&history.state.s)history.back();prepDone()}}}
function prepSheet(){const P=prepData();if(!P||!openPrep)return "";
  return openPrep.kind==="month"?monthSheet():openPrep.kind==="target"?targetSheet():openPrep.kind==="pool"?poolSheet():openPrep.kind==="review"?reviewSheet(P):openPrep.kind==="finish"?finishSheet(P):openPrep.kind==="add"?addSheet(P):backlogSheet(P)}
function openPrepSheet(o){openPrep=o;history.pushState({s:1},"");render();scrollTo(0,0)}
function bindToday(){const P=prepData();if(!P)return;const m=$("main");
  m.onclick=e=>{if(e.target.closest("#tHero")){tab="hero";render();scrollTo(0,0);return}
    const ms=e.target.closest("[data-markseen]");if(ms){const x=P.reviews.find(v=>v.id===ms.dataset.markseen);if(x)prepAct(()=>putReview({...x,marked:{...x.marked,seen:true}}));return}
    const sm=e.target.closest("[data-selfmark]");if(sm){openPrepSheet({kind:"review",review:sm.dataset.selfmark});return}
    if(e.target.closest("#tSession a[data-help]")){const s=openSessionP(P);if(s)helpOpenedP(s);return}
    if(e.target.closest("[data-peek]")){const s=openSessionP(P),tm=timerOf(s);tm.peek=true;LS.set("timer",tm);helpOpenedP(s);render();return}
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.tmin){tMin=+b.dataset.tmin;LS.set("tmin",tMin);render()}
    else if(b.dataset.energy){tEnergy=b.dataset.energy;LS.set("tenergy",tEnergy);render()}
    else if(b.dataset.day)prepAct(()=>{putRow("prep_goals","day:"+today(),null,null,{type:b.dataset.day,minutes:P.day_types[b.dataset.day]});tMin=P.day_types[b.dataset.day]||tMin;LS.set("tmin",tMin)});
    else if(b.dataset.start)prepAct(()=>startTask(P,b.dataset.start),"Started. The timer runs here.");
    else if(b.dataset.defer)prepAct(()=>deferTask(P,b.dataset.defer),"Moved to tomorrow.");
    else if(b.id==="tPause"){const s=openSessionP(P),tm=timerOf(s);if(tm.pausedAt){tm.pausedMs+=Date.now()-tm.pausedAt;tm.pausedAt=null}else tm.pausedAt=Date.now();LS.set("timer",tm);render()}
    else if(b.id==="tFinish")openPrepSheet({kind:"finish",session:openSessionP(P).id});
    else if(b.id==="tDrop")prepAct(()=>{const s=openSessionP(P),d={...s};delete d.id;delete d.aim;delete d.track;putRow("prep_sessions",s.id,s.aim,s.track,d,true);
      const t=s.task&&P.tasks.find(x=>x.id===s.task);if(t&&t.status==="in progress")saveTask({...t,status:"ready"});LS.del("timer")},"Session discarded.");
    else if(b.dataset.review)openPrepSheet({kind:"review",review:b.dataset.review});
    else if(b.id==="tQuick")startQuick();
    else if(b.id==="tTargetSet")openPrepSheet({kind:"target"});
    else if(b.id==="tMonth")openPrepSheet({kind:"month"});
    else if(b.id==="tAdd")openPrepSheet({kind:"add"});else if(b.id==="tLog")openPrepSheet({kind:"finish",session:null});else if(b.id==="tBacklog")openPrepSheet({kind:"backlog"})};
}
function deferTask(P,id){const t=P.tasks.find(x=>x.id===id),d=new Date();d.setDate(d.getDate()+1);
  const until=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  saveTask({...t,status:"deferred",deferred_until:until,deferred_at:new Date().toISOString(),deferred_count:(t.deferred_count||0)+1})}
function bindPrepSheet(){const P=prepData();$("close").onclick=closeSheet;
  if(openPrep.kind==="pool"){bindPoolSheet();return}
  if(openPrep.kind==="month")return;
  if(openPrep.kind==="target"){const done=(data,msg)=>{putRow("prep_goals","target:software","software",null,data);openPrep=null;if(history.state&&history.state.s)history.back();prepDone(msg)};
    $("tgForm").onsubmit=e=>{e.preventDefault();const d=$("tgDate").value,h=+$("tgHours").value;
      try{if(!d||d<=today())throw new Error("Pick a date after today.");if(!(h>=1&&h<=80))throw new Error("Hours a week must be between 1 and 80.");
        done({date:d,hours:Math.round(h*10)/10},"Target saved.")}catch(err){toast(err.message)}};
    if($("tgClear"))$("tgClear").onclick=()=>done({},"Target cleared.");return}
  if(openPrep.kind==="finish"){let out="done",ai=0;const s=openPrep.session&&P.sessions.find(x=>x.id===openPrep.session);
    document.querySelectorAll("[data-out]").forEach(b=>b.onclick=()=>{out=b.dataset.out;document.querySelectorAll("[data-out]").forEach(x=>{x.classList.toggle("on",x===b);x.setAttribute("aria-pressed",x===b)})});
    document.querySelectorAll("[data-ai]").forEach(b=>b.onclick=()=>{ai=+b.dataset.ai;document.querySelectorAll("[data-ai]").forEach(x=>{x.classList.toggle("on",x===b);x.setAttribute("aria-pressed",x===b)})});
    $("fInt").onchange=e=>$("fIntWhy").classList.toggle("hide",!e.target.checked);
    if($("fTask"))$("fTask").onchange=e=>{$("fNew").classList.toggle("hide",!!e.target.value);$("fTr").classList.toggle("hide",!!e.target.value)};
    $("finForm").onsubmit=e=>{e.preventDefault();const b={minutes:+$("fMin").value,outcome:out,ai_level:ai,notes:$("fNotes").value,interrupted:$("fInt").checked,interruption:$("fIntWhy").value};
      if($("fAlone")&&$("fAlone").value!=="")b.alone_minutes=Math.min(+$("fAlone").value,b.minutes);if($("fRecall"))b.recall=$("fRecall").value.trim().slice(0,2000);
      try{if(s)closeSession(P,s,b);
        else{const tid=$("fTask").value,t=tid&&P.tasks.find(x=>x.id===tid),title=t?t.title:$("fTitle").value.trim();if(!title)throw new Error("Say what you worked on.");
          closeSession(P,{id:rid("s"),aim:t?t.aim:"software",track:t?t.track:$("fTrack").value,task:t?t.id:null,title,started_at:new Date(Date.now()-b.minutes*6e4).toISOString(),timer:false},b)}
        openPrep=null;if(history.state&&history.state.s)history.back();prepDone(s?"Saved.":"Time logged.")}catch(err){toast(err.message)}}}
  else if(openPrep.kind==="review"){const r=P.reviews.find(x=>x.id===openPrep.review),plan=r&&Today.reviewTest(r,today());
    const done=(outcome,rec)=>{const {days,again}=reviewDone(P,r,outcome,rec),msg=again?"Look at the answer now; it comes back once more today.":`Next review in ${days} day${days===1?"":"s"}.`;
      const nx=Today.dueList(P.reviews,today()).find(x=>x.id!==r.id&&x.again!==today());   // more due: the next one slides in
      if(nx){openPrep={kind:"review",review:nx.id};prepDone(msg);return}
      openPrep=null;if(history.state&&history.state.s)history.back();prepDone(msg)};
    document.querySelectorAll("[data-rvout]").forEach(b=>b.onclick=()=>{try{done(b.dataset.rvout)}catch(err){toast(err.message)}});
    if(plan&&plan.mode==="quiz"){const sh=$("sheet");
      sh.querySelectorAll(".qzo").forEach(g=>g.onclick=e=>{const b=e.target.closest("[data-opt]");if(!b||b.disabled)return;g.querySelectorAll("[data-opt]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))});
      $("qzCheck").onclick=()=>{const right=[];
        for(const i of plan.idx){const x=r.quiz[i],el=sh.querySelector(`.qz[data-qi="${i}"]`);
          if(x.o){const b=el.querySelector('[aria-pressed="true"]');if(!b){toast("Answer all of them first (a guess is fine).");return}right.push(b.dataset.opt==="0")}
          else{const v=el.querySelector(".qzt").value;if(!v.trim()){toast("Answer all of them first (a guess is fine).");return}right.push(Today.titaOk(v,x.a))}}
        plan.idx.forEach((i,k)=>{const x=r.quiz[i],el=sh.querySelector(`.qz[data-qi="${i}"]`);el.querySelectorAll("button,input").forEach(c=>c.disabled=true);
          if(x.o)el.querySelectorAll("[data-opt]").forEach(b=>{if(b.dataset.opt==="0")b.classList.add("right");else if(b.getAttribute("aria-pressed")==="true")b.classList.add("wrong")});
          el.querySelector(".qzr").innerHTML=(right[k]?`<b class="ok">Right.</b>`:`<b class="bad">Not quite.</b>${x.a?` Answer: ${esc(x.a[0])}.`:""}`)+(x.w?` ${esc(x.w)}`:"")});
        const n=right.filter(Boolean).length;
        $("rvAct").innerHTML=`<p class="meta" style="margin:4px 0 10px">${n} of ${right.length} right</p><button class="btn primary block" id="qzDone">Done</button>`;
        $("qzDone").onclick=()=>{try{done("recalled",{right})}catch(err){toast(err.message)}}}}
    else if(plan&&plan.points.length){const pts=r.pending?r.pending.points:plan.points,ans=r.pending?r.pending.answer:"";
    const showPts=()=>{$("rvAct")?.remove();
      $("rvRes").innerHTML=`<div class="lbl">Tick the points you got</div><div class="pts">${pts.map((t,k)=>`<label class="card"><input type="checkbox" data-pt="${k}"><span>${esc(t)}</span></label>`).join("")}</div>
        <p class="meta" id="ptScore" style="margin:4px 0 10px"></p><button class="btn primary block" id="ptSave">Save</button>`;
      const got=()=>[...document.querySelectorAll("[data-pt]:checked")].map(x=>+x.dataset.pt),
        score=()=>{const g=got().length;$("ptScore").textContent=`${g} of ${pts.length} points · ${(P.review_outcomes||{})[Today.pointsOutcome(g,pts.length)]||""}`};
      document.querySelectorAll("[data-pt]").forEach(x=>x.onchange=score);score();
      $("ptSave").onclick=()=>{const g=got();try{done(Today.pointsOutcome(g.length,pts.length),{mode:"open",got:g,of:pts.length,...(ans?{answer:ans}:{})})}catch(err){toast(err.message)}}};
    if(r.pending)showPts();else{$("rvShow").onclick=showPts;
      if($("rvSend"))$("rvSend").onclick=()=>{const a=$("rvAns").value.trim();if(!a){toast("Type your answer first.");return}
        putReview({...r,pending:{at:new Date().toISOString(),q:plan.q,points:plan.points,answer:a.slice(0,2000)}});openPrep=null;if(history.state&&history.state.s)history.back();
        prepDone("Sent. The PC's AI marks it when it's next on, and you'll get a notification.")}}}}
  else if(openPrep.kind==="add")$("taskForm").onsubmit=e=>{e.preventDefault();const link=$("kLink").value.trim();
    try{if(link&&!/^https?:\/\//i.test(link))throw new Error("A link starts with https://");
      addTask({title:$("kTitle").value,track:$("kTrack").value,kind:$("kKind").value,minutes:Math.max(5,Math.min(600,+$("kMin").value||30)),difficulty:$("kDiff").value,
        priority:$("kPri").value,links:link?[[link,link]]:[]});openPrep=null;if(history.state&&history.state.s)history.back();prepDone("Task added.")}catch(err){toast(err.message)}};
  else{$("bTrack").onchange=e=>{bTrack=e.target.value;render()};
    $("sheet").onclick=e=>{const b=e.target.closest("button");if(!b)return;
      if(b.dataset.start){prepAct(()=>startTask(P,b.dataset.start),"Started.");openPrep=null;if(history.state&&history.state.s)history.back()}
      else if(b.dataset.defer)prepAct(()=>deferTask(P,b.dataset.defer),"Deferred a day.");
      else if(b.dataset.reject)prepAct(()=>saveTask({...P.tasks.find(x=>x.id===b.dataset.reject),status:"rejected"}),"Marked not relevant.")}}}
setInterval(()=>{const c=$("tClock");if(!c)return;const P=prepData(),s=P&&openSessionP(P);if(s&&!timerOf(s).pausedAt){c.textContent=mmss(elapsed(s));
  if(!timerOf(s).peek&&elapsed(s)>=Today.TRY_FIRST*60000&&document.querySelector("#tSession [data-peek]"))render()}},1000);
