/* Eonova phone app: Prep: readiness, questions, projects, stories, library. Loaded in order by index.html; the files share one global scope. */
"use strict";
/* ---------- Prep (phase 4): readiness, questions, projects, stories, library; the same forms and checks as the PC (library.js) ---------- */
let libEdit=null,pqf={type:"",status:"",q:""};
const LIB_TYPES=["resource","story","project","question","interview"];   // outreach and pitch rows (before v1.4.0) are left unshown
const libRows=type=>prepRows("prep_library").map(r=>({...r.data,id:r.id})).filter(x=>LIB_TYPES.includes(x.type)&&(!type||x.type===type));
const pTopics=()=>((D.meta.prep||{}).evidence||[]).map(e=>({key:e.key,title:e.title,track:e.track}));
const pTopicT=k=>(pTopics().find(o=>o.key===k)||{}).title||k||"";
const pAttempts=()=>prepRows("prep_attempts").map(r=>({...r.data,id:r.id,track:r.track}));
function offersP(){return `<p class="meta" style="margin:0 0 10px;font-size:13px">Your offers side by side, as worked out on your PC at its last sync. Add or change offers on the PC.</p><div class="card">${Today.offersHtml(D.meta.prep.offers,esc,false)}</div>`}
function libEditorP(){if(!libEdit)return "";const it=libEdit.id?libRows().find(x=>x.id===libEdit.id)||{}:libEdit.seed||{};
  const hint=libEdit.type==="story"&&it.id?Lib.storyGaps(it):libEdit.type==="project"&&it.id?Lib.explainMissing(it,pAttempts()):[];
  return `<div class="card" id="libEditor"><h3>${it.id?esc(it.title):"New "+libEdit.type}</h3>${hint.length?`<p class="meta" style="font-size:13px;margin:0 0 8px">${libEdit.type==="story"?"Still needs":"For \"can explain\""}: ${hint.map(esc).join("; ")}</p>`:""}
    ${libEdit.type==="project"&&Lib.ghParse(it.repo)?`<div id="ghBox"><button class="btn sm" id="ghLoad">Show ${esc(Lib.ghParse(it.repo))} on GitHub</button></div>`:""}${Lib.form(libEdit.type,it,pTopics(),"in")}<div class="row2" style="gap:8px"><button class="btn primary grow" id="libSave">Save</button><button class="btn" id="libCancel">Cancel</button>${it.id?`<button class="btn" id="libDel">Delete</button>`:""}</div></div>`}
function libSaveP(){const box=$("libEditor"),b=Lib.read(box,libEdit.type),old=libEdit.id?libRows().find(x=>x.id===libEdit.id):null;
  for(const k of ["job","idea"])if(libEdit.seed&&libEdit.seed[k]&&!(k in b))b[k]=libEdit.seed[k];
  if(!b.title)return toast("Give it a title.");
  if(b.url&&!/^https?:\/\//i.test(b.url))return toast("Links must start with http:// or https://");
  const id=old?old.id:rid({resource:"r",story:"st",project:"pj",question:"q",interview:"iv"}[libEdit.type]),d={...(old||{created_at:new Date().toISOString()}),...b,updated_at:new Date().toISOString()};delete d.id;
  if(libEdit.type==="project"&&d.state==="can explain"){const miss=Lib.explainMissing({...d,id},pAttempts());if(miss.length)return toast("Can explain needs: "+miss.join(", "))}
  libEdit=null;prepAct(()=>putRow("prep_library",id,"software",null,d),"Saved.")}
function insightsP(){const P=prepData();if(!P)return "";const titles={};
  for(const t of ((D.meta.study||{}).tracks||[]))for(const tp of t.topics)titles[tp.key]=tp.title;
  const ins=Today.studyInsights({reviews:P.reviews,attempts:prepRows("prep_attempts").map(r=>r.data),sessions:P.sessions,titles}),pt=poolTopics();
  return `<div class="card" id="insCard" style="margin-top:12px">${Today.insightsHtml(ins,esc,k=>pt.has(k)?`<button class="btn sm" data-tquiz="${esc(k)}" data-ttitle="${esc(titles[k]||k)}">Quiz me</button>`:"")}</div>`}
function readinessP(){const R=(D.meta.prep||{}).readiness||[],W=(D.meta.prep||{}).weak||[];
  return `<p class="meta" style="margin:0 0 10px;font-size:13px">${isMember()?"How ready you are in each area, from your quiz and review answers (not from ticking items done). An area says “not assessed” until you've answered questions on it.":`From what you've shown (attempts, reviews, explanations), not ticks or time. Untested areas say "not assessed". Updated with each PC sync. On the bars: ◆ is your own confidence, and the thin line is where it was a week ago.`}</p>`+
  (W.length?`<div class="card" id="weakCard"><h3>Weak spots</h3><p class="meta" style="font-size:12.5px;margin:0 0 6px">Where recent evidence says it isn't holding${isMember()?"":", weighted by your jobs"}.</p>${W.map(x=>`<div style="margin:8px 0"><b>${esc(x.title)}</b> <span class="meta">· ${esc(x.level)}${x.jobs?` · ${x.jobs} jobs`:""}</span><div class="meta" style="font-size:12.5px">${x.why.map(esc).join(" · ")}</div></div>`).join("")}</div>`:"")+
  R.map(r=>`<div class="card"><h3>${esc(r.title)}</h3>${r.areas.map(a=>`<div style="margin:8px 0"><div class="row2"><span class="grow">${esc(a.title)}</span><span class="meta" style="font-size:12.5px">${esc(a.label)}${a.id!=="comms"&&a.tested!=null?` · ${a.tested}/${a.topics} tested`:""}</span></div>
    <div class="rd-bar ${a.level==null?"na":""}" title="${esc(a.title)}: ${esc(a.label)}">${a.level!=null?`<i style="width:${a.level/4*100}%"></i>`:""}${a.was!=null?`<span class="was" style="left:${a.was/4*100}%"></span>`:""}${a.confidence!=null?`<span class="conf" style="left:${(a.confidence-1)/4*100}%"></span>`:""}</div>
    ${a.next?`<div class="meta" style="font-size:12.5px;margin-top:3px">Next: ${esc(a.next.title)}${a.changes.length?" · changed: "+esc(a.changes[0]):""}</div>`:""}</div>`).join("")}</div>`).join("")+insightsP()}
function questionsP(){const m=D.meta.prep||{},all=Lib.bank(m.bank||[],libRows("question"),pAttempts(),prepRows("prep_reviews").map(r=>r.data),libRows("interview")),f=pqf;
  const list=all.filter(q=>(!f.type||q.type===f.type)&&(!f.status||(f.status==="new"?!q.attempts:f.status==="tried"?q.attempts&&!q.alone:q.alone>0))&&(!f.q||q.title.toLowerCase().includes(f.q.toLowerCase())));
  return `${libEditorP()}<div class="row2" style="gap:8px;flex-wrap:wrap"><select class="in grow" id="pqType" aria-label="Type"><option value="">All types</option>${Lib.C.question_types.map(x=>`<option ${f.type===x?"selected":""}>${esc(x)}</option>`).join("")}</select>
    <select class="in grow" id="pqStatus" aria-label="Status"><option value="">Any record</option>${[["new","Not tried"],["tried","Tried"],["alone","Solved alone"]].map(([v,l])=>`<option value="${v}" ${f.status===v?"selected":""}>${l}</option>`).join("")}</select></div>
    <input class="in" id="pqQ" aria-label="Search the library" placeholder="Search" value="${esc(f.q)}" style="margin:8px 0"><button class="btn block" data-lnew="question">Add your own question</button>
    <p class="meta" style="font-size:12.5px">${list.length} of ${all.length}. Practise from Today${isMember()?"":" or your PC"}; your record shows here.</p>
    ${(()=>{const row=q=>`<div class="note"><span class="t">${q.url?`<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.title)}</a>`:esc(q.title)}<br><span class="meta" style="font-size:12px">${esc(q.type)} · ${esc(pTopicT(q.topic))}${(q.companies||[]).length?" · "+q.companies.slice(0,3).map(esc).join(", "):""}<br>${q.attempts?`${q.attempts} tries · ${q.alone} alone`:"Not tried yet"}</span></span>${q.builtin?"":`<button class="btn sm" data-ledit="${esc(q.id)}">Edit</button>`}</div>`;
      /* members: grouped by topic, each folded, until they filter or search */
      if(isMember()&&!f.q&&!f.type&&!f.status&&list.length){const ts=[...new Set(list.map(q=>q.topic||""))];
        return obGroups("q",ts.map(t=>{const xs=list.filter(q=>(q.topic||"")===t);return {k:t||"other",t:t?pTopicT(t):"Your own",sub:`${xs.filter(q=>q.attempts).length} of ${xs.length} tried`,body:`<div class="card">${xs.map(row).join("")}</div>`}}))}
      return `<div class="card">${list.slice(0,50).map(row).join("")}</div>`})()}`}
function projectsP(){const ps=libRows("project"),ideas=(D.meta.prep||{}).ideas||[];
  return `${libEditorP()}<button class="btn block primary" data-lnew="project">New project</button>
  ${ideas.length?`<div class="tags" style="margin:8px 0">${ideas.map(i=>`<button class="chip" style="flex:0 1 auto;max-width:100%;white-space:normal;text-align:left;height:auto" data-pidea="${esc(i.id)}">+ ${esc(i.title.split(" (")[0])}</button>`).join("")}</div>`:""}
  ${Lib.C.project_states.map(g=>{const xs=ps.filter(p=>p.state===g);return xs.length?`<h3 style="margin:14px 0 6px;text-transform:capitalize">${esc(g)}</h3>${xs.map(p=>{const miss=Lib.explainMissing(p,pAttempts());
    return `<div class="card"><div class="row2"><b class="grow">${esc(p.title)}</b><button class="btn sm" data-ledit="${esc(p.id)}">Open</button></div>${g!=="can explain"&&miss.length?`<p class="meta" style="font-size:12.5px;margin:4px 0 0">For "can explain": ${miss.map(esc).join("; ")}</p>`:""}</div>`}).join("")}`:""}).join("")}`}
function storiesP(){const ss=libRows("story");
  return `${libEditorP()}<p class="meta" style="font-size:13px;margin:0 0 8px">Your real experiences in STAR form. The app shows what's missing; it never writes a story for you.</p><button class="btn block primary" data-lnew="story">New story</button><button class="btn block" id="stIntro" style="margin-top:8px">New "Tell me about yourself"</button>
  ${ss.map(s=>{const g=Lib.storyGaps(s);return `<div class="card" style="margin-top:10px"><div class="row2"><b class="grow">${esc(s.title)}</b><button class="btn sm" data-ledit="${esc(s.id)}">Open</button></div><p class="meta" style="font-size:12.5px;margin:4px 0 0">${g.length?"Still needs: "+g.map(esc).join("; "):"Complete."}</p></div>`}).join("")}`}
const calibP=()=>((prepRows("prep_goals").find(r=>r.id==="calib:software")||{}).data)||{};
function interviewsP(){const xs=libRows("interview").sort((a,b)=>(b.at||"").localeCompare(a.at||""));
  return `${libEditorP()}<p class="meta" style="font-size:13px;margin:0 0 8px">What they asked and how it went.${isMember()?"":" Weak topics come back as reviews after your PC's next sync."}</p><button class="btn block primary" data-lnew="interview">Log an interview</button>
  <div class="card" id="roundsCard" style="margin-top:10px"><h3>Rounds by kind</h3>${Today.roundStatsHtml(Today.roundStats(D.jobs||[],xs),esc)}</div>
  ${Today.prepVsResultsHtml(Today.prepVsResults((D.meta.prep||{}).readiness,Today.roundStats(D.jobs||[],xs),calibP()),esc)}
  ${(()=>{const w=Lib.interviewWeak(xs).slice(0,6),n=Lib.interviewQuestions(xs).length,tt=k=>(pTopics().find(o=>o.key===k)||{}).title||k;
    return w.length||n?`<div class="card" style="margin-top:10px">${w.length?`<h3>Where interviews keep catching you</h3>${w.map(x=>`<p class="meta" style="margin:3px 0"><b>${esc(tt(x.topic))}</b> · ${[x.bad?x.bad+" went badly":"",x.unsure?x.unsure+" unsure":""].filter(Boolean).join(", ")}${x.companies.length?" · "+esc(x.companies.join(", ")):""}</p>`).join("")}`:""}
    ${n?`<p class="meta" style="margin:6px 0 0">${n} question${n>1?"s":""} you were asked are in Questions, to practise.</p>`:""}</div>`:""})()}
  ${xs.map(x=>`<div class="card" style="margin-top:10px"><div class="row2"><b class="grow">${esc(x.title)}</b><button class="btn sm" data-ledit="${esc(x.id)}">Open</button></div>
    <p class="meta" style="font-size:12.5px;margin:4px 0 0">${esc(x.at||"")} · ${esc(x.kind)} · went ${esc(x.went)}${x.round?" · "+esc(x.round):""}</p></div>`).join("")}`}
/* Study → News: the tech headlines your PC fetches (prep/news.py), sent as the cloud meta key "news". Titles and links only. */
let newsTag=LS.get("newstag","");
function newsSavedP(){const u=new Set();libRows("resource").forEach(r=>r.url&&u.add(r.url));return u}
function newsP(){const N=D.meta.news||{},tags=N.tags||{},all=N.items||[],saved=newsSavedP();
  const xs=newsTag==="other"?all.filter(i=>!(i.tags||[]).length):newsTag?all.filter(i=>(i.tags||[]).includes(newsTag)):all;
  const chips=[["","All"]].concat(Object.entries(tags)).concat([["other","Other"]]).map(([k,l])=>`<button class="chip ${newsTag===k?"on":""}" data-ntag="${esc(k)}" aria-pressed="${newsTag===k}">${esc(l)}</button>`).join("");
  return `<p class="meta" style="margin:0 0 8px">Tech headlines ${isMember()?"":"your PC "}fetched ${esc(N.fetched_at?ago(N.fetched_at):"never")}. Save one that's worth learning: it goes to your library as a resource to review.</p>
  <div class="chips" role="group" aria-label="News topics">${chips}</div>
  ${xs.length?xs.map(i=>`<div class="card"><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer" style="font-weight:600;overflow-wrap:anywhere">${esc(i.title)}</a>
    <div class="meta" style="margin-top:4px">${esc(i.source_name)} · ${esc(ago(i.at))}${i.points?` · ${i.points} points`:""}${i.discuss?` · <a href="${esc(i.discuss)}" target="_blank" rel="noopener noreferrer">discussion</a>`:""}</div>
    <div class="row2" style="margin-top:6px"><span class="grow">${(i.tags||[]).map(t=>`<span class="tag">${esc(tags[t]||t)}</span>`).join(" ")}</span>${saved.has(i.url)?`<span class="meta">Saved</span>`:`<button class="btn" data-nsave="${esc(i.url)}">Worth learning</button>`}</div></div>`).join("")
  :`<div class="empty"><b>${all.length?"Nothing under this topic right now":"No headlines yet"}</b>${all.length?"Try All.":(isMember()?"None yet.":"They arrive after your PC's next job fetch.")}</div>`}`}
function bindNews(){document.querySelectorAll("[data-ntag]").forEach(b=>b.onclick=()=>{newsTag=b.dataset.ntag;LS.set("newstag",newsTag);render()});
  document.querySelectorAll("[data-nsave]").forEach(b=>b.onclick=()=>{const i=((D.meta.news||{}).items||[]).find(x=>x.url===b.dataset.nsave);if(!i)return;
    prepAct(()=>{const at=new Date().toISOString();putRow("prep_library",rid("r"),"software",null,{...Lib.DEFAULTS.resource,type:"resource",title:i.title.slice(0,200),url:i.url,kind:"article",status:"to review",created_at:at,updated_at:at})},"Saved to your library.")})}
function libraryP(){const rs=libRows("resource");
  return `${libEditorP()}<button class="btn block primary" data-lnew="resource">Add a resource</button>${Lib.C.resource_status.map(st=>{const xs=rs.filter(r=>r.status===st);return xs.length?`<h3 style="margin:14px 0 6px;text-transform:capitalize">${esc(st)}</h3>${xs.map(r=>`<div class="card"><div class="row2"><span class="grow">${r.url?`<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a>`:esc(r.title)}<br><span class="meta" style="font-size:12px">${[r.kind,pTopicT(r.topic)].filter(Boolean).map(esc).join(" · ")}</span></span><button class="btn sm" data-ledit="${esc(r.id)}">Open</button></div></div>`).join("")}`:""}).join("")}`}
function bindLib(){const m=$("main");
  m.querySelectorAll("#insCard [data-tquiz]").forEach(b=>b.onclick=()=>startPool(b.dataset.tquiz,b.dataset.ttitle));
  m.querySelectorAll("[data-lnew]").forEach(b=>b.onclick=()=>{libEdit={type:b.dataset.lnew};render();scrollTo(0,0)});
  m.querySelectorAll("[data-ledit]").forEach(b=>b.onclick=()=>{const it=libRows().find(x=>x.id===b.dataset.ledit);libEdit={type:it.type,id:it.id};render();scrollTo(0,0)});
  m.querySelectorAll("[data-pidea]").forEach(b=>b.onclick=()=>{const i=((D.meta.prep||{}).ideas||[]).find(x=>x.id===b.dataset.pidea);libEdit={type:"project",seed:{title:i.title,idea:i.id}};render();scrollTo(0,0)});
  if($("libSave"))$("libSave").onclick=libSaveP;
  if($("stIntro"))$("stIntro").onclick=()=>{libEdit={type:"story",seed:{...Lib.INTRO}};render();scrollTo(0,0)};
  m.querySelectorAll("[data-calok],[data-calno]").forEach(b=>b.onclick=()=>{const id=b.dataset.calok||b.dataset.calno,ok=!!b.dataset.calok;
    const x=Today.prepVsResults((D.meta.prep||{}).readiness,Today.roundStats(D.jobs||[],libRows("interview")),{}).find(y=>y.id===id)||{};
    prepAct(()=>{if(ok&&x.verdict==="over")for(const g of (x.gaps||[]).slice(0,2)){const [tr,...tp]=g.key.split("/");
        putRow("prep_tasks",rid("t"),"software",tr,{title:`Study ${g.title} (from your interview results)`,topic:tp.join("/"),kind:"reading",minutes:45,difficulty:"medium",
          priority:"high",status:"ready",links:[],created_at:new Date().toISOString(),source:{type:"calibration",ref:id}})}
      putRow("prep_goals","calib:software","software",null,{...calibP(),[id]:ok?"accepted":"dismissed"})},ok&&x.verdict==="over"&&(x.gaps||[]).length?"Added to your plan as ready tasks.":"Noted.")});
  if($("ghLoad"))$("ghLoad").onclick=async()=>{const b=$("ghLoad"),it=libRows().find(x=>x.id===libEdit.id)||{};b.disabled=true;b.textContent="Asking GitHub…";
    try{$("ghBox").innerHTML=Lib.repoHtml(await Lib.ghFetch(it.repo),esc)}catch(e){toast(e.message);b.disabled=false;b.textContent="Try GitHub again"}};
  if($("libCancel"))$("libCancel").onclick=()=>{libEdit=null;render()};
  if($("libDel"))$("libDel").onclick=()=>{const it=libRows().find(x=>x.id===libEdit.id);libEdit=null;prepAct(()=>putRow("prep_library",it.id,"software",null,(({id,...d})=>d)(it),true),"Deleted.")};
  [["pqType","type"],["pqStatus","status"]].forEach(([id,k])=>{if($(id))$(id).onchange=()=>{pqf[k]=$(id).value;render()}});
  if($("pqQ"))$("pqQ").oninput=()=>{pqf.q=$("pqQ").value;const pos=$("pqQ").selectionStart;render();$("pqQ").focus();$("pqQ").setSelectionRange(pos,pos)}}
