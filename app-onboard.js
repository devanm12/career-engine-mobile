/* Eonova phone app: a simpler first run for members (people with their own login; the admin keeps the full app).
   - a welcome of four cards, once for every member (new or not), again from More → How Eonova works;
   - a calm Today: a Start here checklist until its four steps are done, one "Do this now", the rest folded away
     (More → "Show everything on Today" brings the full Today back);
   - Study: three views and More, a tip, a place to start; a one-time tip on Hero and More.
   What a member has seen is kept in their own data (prep_goals "onboarding"), so it follows them to another phone.
   Loaded as a plain script after app-prep.js, before app-extra.js (which draws the first screen). */
var obFold={ideas:false,more:false,views:false,hero:false},obWel=0,obReplay=false;
function obRow(){const r=prepRows("prep_goals").find(x=>x.id==="onboarding");return r?(r.data||{}):{}}
function obSet(patch){putRow("prep_goals","onboarding",null,null,{...obRow(),...patch});LS.set("queue",queue);flush().catch(()=>{})}
const calmToday=()=>isMember()&&!obRow().full_today;
/* the welcome waits until this member's own rows have loaded, so nobody who dismissed it sees it twice */
const welcomeOn=()=>isMember()&&!!D.loadedAt&&!!D.prep&&(obReplay||!obRow().welcome);

/* ---------- the four steps, worked out from what the member has done ---------- */
function obSteps(){const pv=progView(),started=Object.values(pv).some(v=>v&&v.status&&v.status!=="not started");
  const session=prepRows("prep_sessions").some(r=>r.data&&!r.data.open),quiz=prepRows("prep_attempts").some(r=>String((r.data||{}).ref||"").startsWith("tq:"));
  return [
    {k:1,t:"Open a track in Study",d:"Each track is a list of topics to learn",done:!!obRow().opened||started},
    {k:2,t:"Start your first item",d:"Set one to “in progress” and open its video or page",done:started},
    {k:3,t:"Finish one session",d:"Press Start below, then Finish when you're done",done:session},
    {k:4,t:"Try a Quiz me",d:"10 questions on a topic you've studied",done:quiz}]}
function obChecklist(){const s=obSteps(),n=s.filter(x=>x.done).length;if(n===s.length)return "";const next=s.find(x=>!x.done);
  return `<div class="card ob-start" id="obStart"><h3>Start here <span class="meta">${n} of ${s.length}</span></h3><div class="bar"><i style="--p:${Math.round(100*n/s.length)}%"></i></div>
    <ol class="ob-steps">${s.map(x=>`<li class="${x.done?"done":""}"><span class="n" aria-hidden="true">${x.done?"✓":x.k}</span><span class="t">${esc(x.t)}${x.done?"":`<small>${esc(x.d)}</small>`}</span>${x===next?`<button class="btn sm" data-obgo="${x.k}" aria-label="Go: ${esc(x.t)}">Go</button>`:""}${x.done?'<span class="sr">done</span>':""}</li>`).join("")}</ol></div>`}
function obGo(k){const P=prepData(),st=(D.meta||{}).study;
  const trackOf=id=>st&&st.tracks.some(t=>t.id===id)?id:(st&&st.tracks[0]||{}).id;
  if(k==="1"){tab="study";studyView="tracks";LS.set("sview","tracks");openTrack=null;render();scrollTo(0,0);return}
  if(k==="2"){const r=P&&Today.rank(P,tMin||30,tEnergy,new Date());tab="study";openTrack=trackOf(r&&r.main&&r.main.track);history.pushState({s:1},"");render();scrollTo(0,0);return}
  if(k==="3"){const c=document.querySelector(".pick.main")||document.querySelector(".pick");if(c){c.scrollIntoView({block:"center",behavior:stillMotion()?"auto":"smooth"});c.classList.add("ob-flash");setTimeout(()=>c.classList.remove("ob-flash"),1600)}return}
  if(k==="4"){const pv=progView(),key=Object.keys(pv).find(x=>pv[x]&&pv[x].status&&pv[x].status!=="not started");
    tab="study";openTrack=trackOf(key&&key.split("/")[0]);history.pushState({s:1},"");render();scrollTo(0,0);toast("Press “Quiz me” on a topic you've studied.")}}

/* ---------- the calm Today ---------- */
function calmTodayHtml(P,r,w,open,day,h){
  const main=r.rest?pickCard(P,"main","Do this now",r.lighter):pickCard(P,"main","Do this now",r.main);
  const others=[r.rest?"":pickCard(P,"lighter","Lighter",r.lighter),r.rest?"":pickCard(P,"challenge","Challenge (optional)",r.challenge),quickCardP()].filter(Boolean);
  const fold=(k,label,hint)=>`<button class="fold" data-obfold="${k}" aria-expanded="${obFold[k]}"><span>${label}</span><span class="meta">${hint} ${obFold[k]?"▴":"▾"}</span></button>`;
  return `${heroCardP()}${obChecklist()}${sessionCardP(P,open)}${marksCardP(P)}${reviewsCardP(P)}
  <div class="card"><div class="lbl">How much time do you have?</div><div class="seg" role="group" aria-label="Time you have">${[15,30,45,60].map(m=>`<button data-tmin="${m}" class="${m===tMin?"on":""}" aria-pressed="${m===tMin}">${m} min</button>`).join("")}</div></div>
  ${r.rest?`<div class="card"><b>Rest day.</b> <span class="meta">Nothing is needed today. Here's something light if you feel like it.</span></div>`:""}
  ${r.none?`<div class="card"><span class="meta">${esc(r.none.why)}</span></div>`:""}
  ${main||(!r.none?`<div class="empty"><b>Nothing to suggest yet</b>Open Study, pick a track and start an item.</div>`:"")}
  ${others.length?fold("ideas",`${others.length} other idea${others.length===1?"":"s"}`,obFold.ideas?"Hide":"Show")+(obFold.ideas?others.join(""):""):""}
  ${fold("more","More options",obFold.more?"Hide":"Energy, kind of day, add or log time")}
  ${obFold.more?`<div class="week"><b>This week</b><span class="meta">${w.sessions} session${w.sessions===1?"":"s"} · ${h(w.minutes)}</span>${(D.meta.prep||{}).report?`<button class="btn sm" id="tMonth" style="margin-left:auto">This month</button>`:""}</div>
    ${Today.interviewPrepHtml((D.meta.prep||{}).interview,esc)}${targetCardP()}
    <div class="card"><div class="lbl">Energy</div><div class="seg" role="group" aria-label="Energy">${["low","medium","high"].map(e=>`<button data-energy="${e}" class="${e===tEnergy?"on":""}" aria-pressed="${e===tEnergy}">${e[0].toUpperCase()+e.slice(1)}</button>`).join("")}</div>
      <div class="lbl">Today is</div><div class="seg" role="group" aria-label="What kind of day">${Object.entries(P.day_types).map(([k,m])=>`<button data-day="${k}" class="${(day||{}).type===k?"on":""}" aria-pressed="${(day||{}).type===k}">${k[0].toUpperCase()+k.slice(1)}${m?` · ${m}`:""}</button>`).join("")}</div></div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px"><button class="btn" style="flex:1 1 auto" id="tAdd">Add a task</button><button class="btn" style="flex:1 1 auto" id="tLog">Log time</button><button class="btn" style="flex:1 1 auto" id="tBacklog">Backlog</button></div>`:""}`}

/* ---------- tips, shown once each ---------- */
const OB_TIPS={
  study:["Pick a track to begin","Each track is a list of topics. Open one, tap a video or page to learn, then set the item to “done”. New here? Start with the first track."],
  hero:["Your hero grows as you study","Every session and finished item earns XP and coins. Pick a trip to send your hero exploring; coins buy gear in the shop. The game is optional: turn it off under More."],
  more:["Settings live here","Theme, reminders and the game. “How Eonova works” shows the welcome again."]};
function obTip(k){if(!isMember()||(obRow().tips||{})[k])return "";const [t,b]=OB_TIPS[k];
  return `<div class="ob-tip" role="note"><div><b>${esc(t)}</b>${esc(b)}</div><button type="button" data-obtip="${k}" aria-label="Hide this tip">✕</button></div>`}

/* Study for members: three views and More (the rest), the first track marked until an item is started */
const OB_VIEWS=["tracks","problems","questions"];
function obStudyChips(all,tree){if(!isMember())return null;const keep=all.filter(([k])=>OB_VIEWS.includes(k)),rest=all.filter(([k])=>!OB_VIEWS.includes(k));
  const show=obFold.views||rest.some(([k])=>k===studyView);
  return `<div class="chips" role="group" aria-label="Study views">${keep.concat(show?rest:[]).map(([k,l])=>`<button class="chip ${studyView===k?"on":""}" data-sv="${k}">${l}</button>`).join("")}${show?tree:""}${rest.length||tree?`<button class="chip" data-obfold="views" aria-expanded="${show}">${show?"Less ▴":"More ▾"}</button>`:""}</div>`}
const obStartBadge=i=>isMember()&&i===0&&!obSteps()[1].done?` <span class="ob-badge">Start here</span>`:"";

/* long lists (Problems, Questions) for members: one folded row per group, opened one at a time by tapping */
const obOpen=new Set();
function obGroups(ns,gs){return gs.filter(Boolean).map(g=>{const id=ns+":"+g.k,open=obOpen.has(id);
  return `<button class="fold ob-grp" data-obgrp="${esc(id)}" aria-expanded="${open}"><span>${esc(g.t)}</span><span class="meta">${esc(g.sub)} ${open?"▴":"▾"}</span></button>${open?g.body:""}`}).join("")}

/* ---------- the welcome ---------- */
const OB_WEL=[
  ["👋","Welcome to Eonova","It helps you get ready for software interviews, a little each day. Four quick things, then you're in."],
  ["study","Learn in Study","Pick a track, like DSA. Each item has a video or page. Set it to “in progress” while you learn and “done” when you're through."],
  ["today","Today plans your session","Say how much time you have and Today suggests what to do. Press Start, then Finish. That's the whole routine."],
  ["hero","Your hero grows with you","Everything you study levels up your hero. It's optional: you can turn the game off under More."]];
function welcomeHtml(){const i=Math.min(obWel,OB_WEL.length-1),[pic,t,b]=OB_WEL[i],last=i===OB_WEL.length-1,st=(D.meta||{}).study,t0=st&&st.tracks[0];
  const art=pic==="hero"?(gameOn()&&gameState()?Game.heroOf(gameState(),170,{mood:"happy",level:1}):`<span class="ob-big" aria-hidden="true">🛡️</span>`)
    :pic==="study"?`<div class="ob-mini"><div class="r"><b>${esc(t0?t0.title:"DSA: concepts")}</b><span class="meta">0/${t0?t0.total:37}</span></div><div class="bar"><i style="--p:0%"></i></div><div class="meta" style="margin-top:8px">${esc(t0?t0.topics.slice(0,2).map(x=>x.title).join(" · ")+" · …":"")}</div></div>`
    :pic==="today"?`<div class="ob-mini"><div class="r"><b>Do this now</b><span class="meta">30 min</span></div>A topic from your study path<div style="margin-top:8px"><span class="btn primary sm" aria-hidden="true">Start</span></div></div>`
    :`<span class="ob-big" aria-hidden="true">${pic}</span>`;
  return `<div class="ob-wel" id="obWel" role="dialog" aria-modal="true" aria-labelledby="obT">${last?"":`<button class="ob-skip" data-ob="skip">Skip</button>`}
    <div class="ob-pic">${art}</div><h2 id="obT">${esc(t)}</h2><p>${esc(b)}</p>
    <div class="ob-dots" aria-label="Card ${i+1} of ${OB_WEL.length}">${OB_WEL.map((_,k)=>`<i class="${k===i?"on":""}"></i>`).join("")}</div>
    <div class="ob-btns">${i?`<button class="btn" data-ob="back">Back</button>`:""}<button class="btn primary" data-ob="${last?"done":"next"}">${last?"Let's start":"Next"}</button></div></div>`}

/* ---------- More: for members ---------- */
function obMoreCard(){if(!isMember())return "";
  return `<div class="card"><h3>Getting started</h3><button class="btn block" data-ob="replay">How Eonova works</button>
    <label style="display:flex;gap:10px;align-items:center;margin-top:10px"><input type="checkbox" class="check" id="obFull" ${obRow().full_today?"checked":""}> Show everything on Today</label>
    <p class="meta" style="margin:8px 0 0">Off keeps Today simple: one thing to do now, the rest folded away.</p></div>`}

/* one listener for all of it */
document.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest("[data-ob],[data-obgo],[data-obfold],[data-obtip],[data-obgrp]");if(!t)return;
  if(t.dataset.obgrp){const k=t.dataset.obgrp;obOpen.has(k)?obOpen.delete(k):obOpen.add(k);render();return}
  if(t.dataset.ob){const a=t.dataset.ob;
    if(a==="next")obWel++;else if(a==="back")obWel=Math.max(0,obWel-1);
    else if(a==="replay"){obReplay=true;obWel=0;scrollTo(0,0)}
    else{if(!obRow().welcome)obSet({welcome:new Date().toISOString()});obReplay=false;obWel=0;if(a==="done"){tab="today";openTrack=openJob=openPrep=null}scrollTo(0,0)}
    render();const f=document.querySelector("#obWel [data-ob=next],#obWel [data-ob=done]");if(f)f.focus({preventScroll:true});return}
  if(t.dataset.obgo){obGo(t.dataset.obgo);return}
  if(t.dataset.obfold){obFold[t.dataset.obfold]=!obFold[t.dataset.obfold];render();return}
  if(t.dataset.obtip){obSet({tips:{...(obRow().tips||{}),[t.dataset.obtip]:1}});render()}});
document.addEventListener("change",e=>{if(e.target&&e.target.id==="obFull"){obSet({full_today:e.target.checked});render()}});
