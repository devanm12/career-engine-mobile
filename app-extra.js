/* Eonova phone app: reminders and the job-search additions; starts the app. Loaded in order by index.html; the files share one global scope. */
"use strict";
/* ---------- Reminders (phase 5): settings (synced, shared with the PC), this phone's notifications, today's list ---------- */
const remSettings=()=>(prepRows("prep_goals").find(x=>x.id==="settings:reminders")||{}).data||{};
function remInput(){const goals=prepRows("prep_goals"),days={};for(const r of goals)if(r.id.startsWith("day:"))days[r.id.slice(4)]=r.data;
  return {settings:remSettings(),days,weekdays:(goals.find(r=>r.id==="weekdays")||{}).data||{},sessions:prepRows("prep_sessions").map(r=>r.data),
    reviews:prepRows("prep_reviews").map(r=>r.data),tasks:prepRows("prep_tasks").map(r=>({...r.data,id:r.id})),jobs:jobsView()}}
const pushKey=()=>((D.meta||{}).push||{}).key;
const iosNeedsHome=()=>/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone;
let remSub=null;
async function remSubState(){try{const reg=await navigator.serviceWorker.getRegistration();remSub=reg&&reg.pushManager?await reg.pushManager.getSubscription():null}catch(e){remSub=null}}
function remindersCard(){const s=Rem.settings(remSettings()),list=Rem.today(remInput(),new Date());
  const can="serviceWorker" in navigator&&"PushManager" in window;
  const phone=!pushKey()?`<p class="meta" style="margin:0">Notifications need the cloud sender: run the setup SQL again and deploy the reminders function (your PC's Settings → Cloud and phone shows how). Your settings save meanwhile.</p>`
    :iosNeedsHome()?`<p class="meta" style="margin:0">On iPhone, notifications work only from the home-screen app: Safari → Share → Add to Home Screen, then open it from there.</p>`
    :!can?`<p class="meta" style="margin:0">This browser can't receive notifications.</p>`
    :remSub?`<p class="meta" style="margin:0 0 8px">This phone gets your reminders.</p><button class="btn block" id="remOff">Stop them on this phone</button>`
    :`<button class="btn primary block" id="remOn">Allow notifications on this phone</button>`;
  return `<div class="card" id="remCard"><h3>Reminders</h3><p class="meta" style="margin:0 0 10px">To help you remember and come back, never to pile up. You choose what, when and how many; nothing in quiet hours.</p>
    ${Rem.form(s,"input")}<button class="btn block" id="remSave">Save reminder settings</button>
    <h3 style="margin:16px 0 6px">This phone</h3>${phone}
    <h3 style="margin:16px 0 6px">Today${s.on?"":" (if they were on)"}</h3>${list.length?list.map(r=>`<div class="note"><span class="t"><b>${esc(Rem.when(r,s))}</b> ${esc(r.title)}<br><span class="meta" style="font-size:12.5px">${esc(r.body)}</span></span></div>`).join(""):`<p class="meta" style="margin:0">Nothing today.</p>`}</div>`}
function bindReminders(){if(!$("remCard"))return;
  $("remSave").onclick=()=>{const b=Rem.read($("remCard")),bad=Rem.problems(b);if(bad.length)return toast(bad[0]);
    prepAct(()=>putRow("prep_goals","settings:reminders",null,null,b),b.on?"Reminders saved.":"Saved; reminders are off.")};
  if($("remOn"))$("remOn").onclick=async()=>{try{
      if(await Notification.requestPermission()!=="granted")return toast("Notifications weren't allowed. You can allow them in the phone's settings.");
      const reg=await navigator.serviceWorker.ready;
      const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Rem.unb64u(pushKey())});
      const j=sub.toJSON();await rest("push_subscriptions?on_conflict=endpoint",{method:"POST",body:{endpoint:j.endpoint,keys:j.keys},headers:{Prefer:"resolution=ignore-duplicates,return=minimal"}});
      remSub=sub;toast("This phone will get your reminders.");render()}catch(e){toast("Couldn't turn notifications on: "+e.message)}};
  if($("remOff"))$("remOff").onclick=async()=>{try{const ep=remSub.endpoint;await remSub.unsubscribe();
      await rest("push_subscriptions?endpoint=eq."+encodeURIComponent(ep),{method:"DELETE"});remSub=null;toast("Stopped on this phone.");render()}catch(e){toast("Couldn't stop them: "+e.message)}}}


/* ---------- job-search additions (phase 6): settings (synced, shared with the PC), apply today, no reply, results ---------- */
const jsSettings=()=>JobSearch.settings((prepRows("prep_goals").find(x=>x.id==="settings:jobsearch")||{}).data);
const jsOn=()=>!isMember()&&!!(D.meta&&D.meta.prep)&&jsSettings().on;
function jsTopHtml(){if(!jsOn()||fStatus!=="active"||fQuery)return "";const s=jsSettings(),js=jobsView(),q=JobSearch.applyToday(js,s),gh=JobSearch.ghosted(js,s);
  const row=(j,btns,lab)=>`<div class="note"><span class="t"><a href="#" data-open="${j.id}">${esc(j.title)}</a><br><span class="meta" style="font-size:12.5px">${esc(j.company)}${lab?"":` · score ${j.score}`} · ${esc(lab||(JobSearch.age(j)||{}).label||"")}</span></span>${btns}</div>`;
  return `${q.length?`<div class="card" id="applyToday"><h3>Apply today (${q.length})</h3><p class="meta" style="margin:0 0 6px;font-size:13px">Fresh postings at your score or above, one per company. Applying early counts most.</p>
    ${q.map(j=>row(j,`<button class="btn sm" data-jsapp="${j.id}">Applied</button>`)).join("")}</div>`:""}
  ${gh.length?`<div class="card" id="noReply"><h3>No reply after ${s.ghost_days} days (${gh.length})</h3>${gh.map(j=>row(j,`<span style="display:flex;flex-direction:column;gap:4px"><button class="btn sm" data-jsfu="${j.id}">Follow up today</button><button class="btn sm" data-jsnr="${j.id}">No reply</button></span>`,"applied "+fmtDate(j.applied_at))).join("")}</div>`:""}`}
function jsBadges(j){if(!jsOn())return "";const a=JobSearch.age(j),rp=JobSearch.reposted(jobsView()).get(JobSearch.simKey(j)),bf=JobSearch.before(j,jobsView());
  return `${a?`<span class="tag ${a.days<=jsSettings().fresh_days?"ok":""}">${esc(a.label)}</span>`:""}${rp?`<span class="tag warn" title="The same title here, posted ${rp} separate times">reposted ${rp}×</span>`:""}
    ${bf.length?`</div><p class="meta" style="margin:-4px 0 12px;font-size:13px">You applied to <b>${esc(bf[0].title)}</b> here on ${esc(fmtDate(bf[0].applied_at))} (status: ${esc(bf[0].status)})${bf.length>1?` and ${bf.length-1} more`:""}.</p><div>`:""}`}
function resultsCard(){if(!jsOn())return "";const f=JobSearch.funnel(jobsView(),jsSettings()),r=((D.meta||{}).jobsearch||{}).reply||{},P=JobSearch.pct,a=f.all;
  const line=x=>`${x.applied} applied · ${P(x.replied,x.applied)} replied · ${P(x.interview,x.applied)} interview · ${P(x.offer,x.applied)} offer`;
  return `<div class="card" id="resultsCard"><h3>Results</h3>${a.applied?`<p style="margin:0 0 8px">${line(a)}</p>`:`<p class="meta" style="margin:0">Nothing applied yet: results start with your first application.</p>`}
    ${a.applied?Object.entries(f.splits).map(([n,rows])=>`<p class="meta" style="margin:10px 0 4px;font-weight:600">${esc(n)}</p>${rows.map(x=>`<div class="meta" style="font-size:13px">${esc(x.key)}: ${x.enough?line(x):`${x.applied} applied (not enough yet: from ${jsSettings().min_split})`}</div>`).join("")}`).join(""):""}
    ${Object.keys(f.rejections).length?`<p class="meta" style="margin:10px 0 4px;font-weight:600">Rejections</p><div class="meta" style="font-size:13px">${Object.entries(f.rejections).map(([k,n])=>`${esc(k)}: ${n}`).join(" · ")}</div>`:""}
    <p class="meta" style="margin:10px 0 0;font-size:13px">${r.enough?`Replies take ${r.median} days (median)${r.slowest&&r.slowest.length?"; slowest: "+r.slowest.map(([c,d])=>`${esc(c)} ${d} d`).join(", "):""}.`:`Time to reply shows from 5 replies (${r.replies||0} so far).`}</p></div>`}
function jsSettingsCard(){if(!(D.meta&&D.meta.prep))return "";const s=jsSettings();
  const num=(k,l,lo,hi)=>`<label class="lf"><span>${l}</span><input class="in" type="number" min="${lo}" max="${hi}" data-js="${k}" value="${s[k]}" style="width:90px"></label>`;
  return `<div class="card" id="jsCard"><h3>Job search</h3><label style="display:flex;gap:10px;align-items:center;margin-bottom:8px"><input type="checkbox" class="check" data-js="on" ${s.on?"checked":""}> Job search additions on</label>
    <p class="meta" style="margin:0 0 10px;font-size:13px">Turn on when you're ready to apply: the apply-today list, the no-reply check, results, freshness and reposted tags, and a follow-up date when you mark a job Applied.</p>
    ${num("today_size","Apply today: up to",1,20)}${num("fresh_days","Fresh: posted within (days)",1,14)}${num("min_score","Lowest score for apply today",0,40)}${num("follow_up_days","Follow up after (days)",1,30)}${num("ghost_days","No-reply check after (days)",7,90)}
    <button class="btn block" id="jsSave">Save</button></div>`}
let qTimer=0;
function bindJobsList(){document.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{fStatus=b.dataset.f;LS.set("fstatus",fStatus);render()});
  const s=$("sort");if(s)s.onchange=()=>{sortBy=s.value;LS.set("sort",sortBy);render()};
  document.querySelectorAll(".job").forEach(bindSwipe)}
function bindJobSearch(){const m=$("main");
  m.querySelectorAll("[data-open]").forEach(a=>a.onclick=e=>{e.preventDefault();openJob=+a.dataset.open;history.pushState({s:1},"");render()});
  m.querySelectorAll("[data-jsapp]").forEach(b=>b.onclick=()=>{const j=jobsView().find(x=>x.id===+b.dataset.jsapp);markApplied(j)});
  m.querySelectorAll("[data-jsfu]").forEach(b=>b.onclick=()=>{edit("job",+b.dataset.jsfu,"follow_up",today());toast("Follow-up set for today.")});
  m.querySelectorAll("[data-jsnr]").forEach(b=>b.onclick=()=>{const id=+b.dataset.jsnr;edit("job",id,"status","Rejected");edit("job",id,"skip_reason","No reply");toast("Marked: no reply.")});
  if($("jsSave"))$("jsSave").onclick=()=>{const box=$("jsCard"),o={on:box.querySelector('[data-js="on"]').checked};
    box.querySelectorAll('input[type="number"][data-js]').forEach(i=>o[i.dataset.js]=parseInt(i.value,10));
    const bad=JobSearch.problems(o);if(bad.length)return toast(bad[0]);const old=(prepRows("prep_goals").find(x=>x.id==="settings:jobsearch")||{}).data||{};
    prepAct(()=>putRow("prep_goals","settings:jobsearch",null,null,{...old,...o}),o.on?"Job search on.":"Saved.")};
  if($("tPortals"))$("tPortals").onclick=()=>prepAct(()=>putRow("prep_goals","portals:"+today(),null,null,{done:true}),"Portal round done.")}
function briefP(j){const b=((((D.meta||{}).jobsearch||{}).briefs)||{})[j.id];if(!b||!jsOn())return "";
  return `<div class="card" id="briefCard"><h3>Prep brief</h3><p style="margin:0 0 6px;font-size:14px"><b>Topics the posting names:</b> ${b.topics.length?b.topics.map(x=>`${esc(x.title)} (${x.pct}%)`).join(", "):"none recognised"}</p>
    ${b.company_prep?`<p style="margin:0 0 6px;font-size:14px"><b>Question list:</b> ${b.company_prep.solved} of ${b.company_prep.total} solved${b.company_prep.todo.length?". Next: "+b.company_prep.todo.slice(0,4).map(x=>esc(x.title)).join(", "):""}</p>`:""}
    <p style="margin:0 0 6px;font-size:14px"><b>Stories:</b> ${b.stories.length?b.stories.map(s=>esc(s.title)).join(", "):"none yet"}</p>
    ${b.ask.length?`<p style="margin:0;font-size:14px"><b>Ask them:</b></p><ul style="margin:4px 0 0;padding-left:18px;font-size:14px">${b.ask.map(q=>`<li>${esc(q)}</li>`).join("")}</ul>`:""}</div>`}
function dlIcs(name,text){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:"text/calendar"}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
function jsTodayP(){if(!jsOn())return "";const s=JobSearch.settings((prepRows("prep_goals").find(x=>x.id==="settings:jobsearch")||{}).data),raw=(prepRows("prep_goals").find(x=>x.id==="settings:jobsearch")||{}).data||{};
  const q=JobSearch.applyToday(jobsView(),s).length,g=JobSearch.ghosted(jobsView(),s).length,ports=raw.portals||[],done=prepRows("prep_goals").some(x=>x.id==="portals:"+today());
  return `<div class="card" id="tJobs"><b>Job search</b><p class="meta" style="margin:4px 0 0">${q} to apply today${g?` · ${g} with no reply`:""}</p>
    ${ports.length?`<p class="meta" style="margin:8px 0 4px">Portal round${done?" (done today)":""}</p><div class="tags">${ports.map(([n,u])=>`<a class="tag info" style="padding:6px 10px;text-decoration:none" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join("")}</div>
      ${done?"":`<button class="btn block" id="tPortals" style="margin-top:8px">Done for today</button>`}`:""}</div>`}
function markApplied(j){edit("job",j.id,"status","Applied");if(jsOn()){const fu=JobSearch.followUpFor(j,jsSettings());if(fu)edit("job",j.id,"follow_up",fu)}
  toast(`${j.title.slice(0,32)}: Applied`)}

/* events */
function bindLock(){if(!$("lockGo"))return;
  const go=async()=>{const b=$("lockGo"),pw=$("lockP").value;if(!pw)return;b.disabled=true;b.textContent="Checking…";
    try{const k=await Crypt.derive(pw,D.meta.crypto);if(!(await Crypt.check(k,D.meta.crypto))){toast("That passphrase doesn't match the one on your PC.");b.disabled=false;b.textContent="Unlock";return}
      LS.set("enckey",k);toast("Unlocked.");if(!stillMotion()){const m=$("main");if(m){m.classList.remove("m-enter");void m.offsetWidth;m.classList.add("m-enter")}}load()}catch(e){toast(e.message);b.disabled=false;b.textContent="Unlock"}};
  $("lockGo").onclick=go;$("lockP").onkeydown=e=>{if(e.key==="Enter")go()}}
function bindMain(){bindLock();
  document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab=b.dataset.tab;openJob=openTrack=openPrep=null;render();scrollTo(0,0)});
  if(tab==="today"&&!openPrep)bindToday();
  if(tab==="hero"&&gameOn())bindHero();
  $("refresh").onclick=()=>load();
  if(tab==="jobs"&&!openJob){const q=$("q");if(q)q.oninput=()=>{fQuery=q.value;clearTimeout(qTimer);
      qTimer=setTimeout(()=>{const r=$("jobsRes");if(!r)return;r.innerHTML=jobsResHtml();bindJobsList();bindJobSearch()},140)};
    bindJobsList()}
  if(tab==="study"){document.querySelectorAll("[data-sv]").forEach(b=>b.onclick=()=>{studyView=b.dataset.sv;libEdit=null;sQ="";LS.set("sview",studyView);render()});bindLib();bindNews();bindSearch();
    if($("goTree"))$("goTree").onclick=()=>{heroView="training";LS.set("heroview",heroView);tab="hero";openTrack=null;render();scrollTo(0,0)};
    document.querySelectorAll("[data-track]").forEach(b=>b.onclick=()=>{openTrack=b.dataset.track;history.pushState({s:1},"");render()});
    document.querySelectorAll("[data-comp]").forEach(b=>b.onclick=()=>{pf={q:"",pattern:"",list:"c:"+b.dataset.comp,open:false};studyView="problems";render();scrollTo(0,0)});
    document.querySelectorAll("[data-prob]").forEach(c=>c.onchange=()=>edit("study","lc:"+c.dataset.prob,"status",c.checked?"done":"not started"));
    const pq=$("pq");if(pq)pq.oninput=()=>{pf.q=pq.value;const pos=pq.selectionStart;render();const n=$("pq");n.focus();n.setSelectionRange(pos,pos)};
    [["pp","pattern"],["pl","list"]].forEach(([id,k])=>{const e=$(id);if(e)e.onchange=()=>{pf[k]=e.value;render()}});
    const po=$("po");if(po)po.onchange=()=>{pf.open=po.checked;render()}}
  if(tab==="more")bindReminders();
  if(tab==="more"||tab==="jobs"||tab==="today")bindJobSearch();
  if(tab==="more"&&$("soundOn"))$("soundOn").onchange=e=>{Game.sound.set(e.target.checked);if(e.target.checked)Game.sound.play("coins")};
  if(tab==="more"&&$("gameOn"))$("gameOn").onchange=e=>prepAct(()=>putRow("prep_goals","settings:game",null,null,{...gameRow(),on:e.target.checked}),e.target.checked?"Game on.":"Game off.");
  if(tab==="more"&&$("heroLook"))$("heroLook").onchange=e=>prepAct(()=>putRow("prep_goals","settings:game",null,null,{...gameRow(),look:e.target.value}),"Hero updated.");
  if(tab==="more"){document.querySelectorAll("[data-theme-set]").forEach(b=>b.onclick=()=>{theme=b.dataset.themeSet;LS.set("theme",theme);applyTheme();render()});
    const r=$("reload");if(r)r.onclick=()=>load();const so=$("signout");if(so)so.onclick=async()=>{
    if(queue.length&&!confirm(queue.length+" edits haven't reached the cloud yet (offline). Sign out anyway?"))return;
    try{await fetch(cfg.url+"/auth/v1/logout",{method:"POST",headers:{apikey:cfg.key,Authorization:"Bearer "+session.access_token}})}catch(e){}signOutLocal()}}
  if(openJob)bindJobSheet();if(openTrack)bindTrackSheet();if(openPrep&&$("sheet"))bindPrepSheet()}
function closeSheet(){if(history.state&&history.state.s)history.back();else{openJob=openTrack=openPrep=null;render()}}
addEventListener("popstate",()=>{if(openJob||openTrack||openPrep){openJob=openTrack=openPrep=null;render()}});
function bindJobSheet(){const j=jobsView().find(x=>x.id===openJob);$("close").onclick=closeSheet;loadDesc(j.id);
  document.querySelectorAll("[data-st]").forEach(b=>b.onclick=()=>{if(b.dataset.st===j.status)return;if(b.dataset.st==="Applied")return markApplied(j);
    edit("job",j.id,"status",b.dataset.st);if(j.skip_reason&&!["Skipped","Rejected"].includes(b.dataset.st))edit("job",j.id,"skip_reason",null)});
  document.querySelectorAll("[data-skip]").forEach(b=>b.onclick=()=>edit("job",j.id,"skip_reason",b.dataset.skip));
  $("fu").onchange=e=>edit("job",j.id,"follow_up",e.target.value||null);
  $("fu7").onclick=()=>{const d=new Date(Date.now()+7*864e5);edit("job",j.id,"follow_up",d.toISOString().slice(0,10));toast("Follow-up set for "+fmtDate(d.toISOString().slice(0,10)))};
  $("pe").onchange=e=>edit("job",j.id,"pay_estimate_lpa",e.target.value===""?null:+e.target.value);
  $("ivAdd").onclick=()=>{const l=ivCollect();const d=new Date(Date.now()+864e5);l.push({at:d.toISOString().slice(0,10)+"T11:00",round:"",with:"",notes:""});
    edit("job",j.id,"interviews",l);if(["New","Saved","Prepared","Applied"].includes(j.status)){edit("job",j.id,"status","Interview");toast("Status set to Interview.")}};
  document.querySelectorAll("#sheet .iv [data-k]").forEach(i=>i.onchange=()=>edit("job",j.id,"interviews",ivCollect()));
  document.querySelectorAll("[data-ivrm]").forEach(b=>b.onclick=()=>{const l=ivCollect();l.splice(+b.dataset.ivrm,1);edit("job",j.id,"interviews",l)});
  document.querySelectorAll("[data-ivcal]").forEach(b=>b.onclick=()=>dlIcs(`interview-${j.id}.ics`,JobSearch.icsFor(j,ivCollect()[+b.dataset.ivcal])));
  document.querySelectorAll("[data-fucal]").forEach(b=>b.onclick=()=>dlIcs(`follow-up-${j.id}.ics`,JobSearch.icsFor(j)));
  $("dmore").onclick=()=>{const d=$("desc");d.classList.toggle("full");$("dmore").textContent=d.classList.contains("full")?"Show less":"Show all"}}
function bindTrackSheet(){$("close").onclick=closeSheet;
  document.querySelectorAll("[data-tquiz]").forEach(b=>b.onclick=()=>startPool(b.dataset.tquiz,b.dataset.ttitle));
  document.querySelectorAll("[data-item]").forEach(s=>s.onchange=()=>{const it=s.dataset.item,v=s.value;edit("study",it,"status",v);
    if(v==="done")fxDone(document.querySelector(`#sheet select[data-item="${CSS.escape(it)}"]`)?.closest(".row2"))});}
/* pull down to refresh: from the top of a screen, pulling down past the mark runs the same sync as the refresh button
   (the page's overscroll-behavior turns off the browser's own reload on purpose, so this is the app's own gesture).
   The pulled spinner looks like the refresh button and stays under your finger while you hold; let go past the mark
   and it's thrown into the refresh button at the top right, the sync starting as it lands, so there's one spinner.
   Not inside a sheet, not on a swipeable job card, not while a sync runs; sideways swipes don't count. */
(function(){const PULL=70,MAX=110,FLY=380;let y0=null,x0=0,dy=0,dir=null,flying=false;
  const ind=()=>{let el=$("ptr");if(!el){el=document.createElement("div");el.id="ptr";el.setAttribute("aria-hidden","true");el.innerHTML=ICON.sync;document.body.appendChild(el)}return el};
  const show=d=>{if(flying)return;const el=ind(),k=Math.min(d,MAX);el.classList.remove("back","spin","fly");el.classList.toggle("ready",d>=PULL);
    el.style.transform=`translateY(${k-48}px)`;el.style.opacity=String(Math.min(1,d/PULL));el.firstElementChild.style.transform=`rotate(${Math.round(d*3)}deg)`};
  const hide=()=>{const el=$("ptr");if(!el||flying)return;el.classList.add("back");el.classList.remove("ready","spin","fly");el.style.transform="translateY(-48px)";el.style.opacity="0"};
  const merge=()=>{const el=ind(),btn=$("refresh"),still=matchMedia("(prefers-reduced-motion:reduce)").matches;
    if(!btn||still){Promise.resolve(load());el.classList.remove("ready");el.style.opacity="0";return}
    const a=el.getBoundingClientRect(),b=btn.getBoundingClientRect(),t0=Math.min(dy,MAX)-48;flying=true;
    el.classList.remove("back","ready");el.classList.add("fly","spin");
    el.style.transform=`translate(${Math.round(b.left+b.width/2-(a.left+a.width/2))}px,${Math.round(t0+b.top+b.height/2-(a.top+a.height/2))}px)`;
    setTimeout(()=>{el.classList.remove("fly","spin");el.style.opacity="0";el.style.transform="translateY(-48px)";flying=false;Promise.resolve(load())},FLY)};
  document.addEventListener("touchstart",e=>{y0=null;
    if(loading||window.scrollY>0||e.touches.length>1||e.target.closest(".sheet,.face,dialog,input,textarea,select"))return;
    y0=e.touches[0].clientY;x0=e.touches[0].clientX;dy=0;dir=null},{passive:true});
  document.addEventListener("touchmove",e=>{if(y0===null)return;const my=e.touches[0].clientY-y0,mx=e.touches[0].clientX-x0;
    if(!dir&&(Math.abs(mx)>8||Math.abs(my)>8))dir=Math.abs(my)>Math.abs(mx)&&my>0?"down":"other";
    if(dir!=="down"||window.scrollY>0){if(dy)hide();y0=null;return}
    dy=my*.55;show(dy)},{passive:true});
  const end=()=>{if(y0===null)return;y0=null;if(dir!=="down")return;
    if(dy>=PULL&&!loading&&!flying)merge();else hide();dy=0};
  document.addEventListener("touchend",end,{passive:true});document.addEventListener("touchcancel",()=>{y0=null;dy=0;hide()},{passive:true})})();

/* swipe: right = Saved, left = Skipped; a short tap opens the details */
function bindSwipe(li){const face=li.querySelector(".face"),id=+li.dataset.id;let x0=0,y0=0,dx=0,dir=null;
  const open=()=>{openJob=id;history.pushState({s:1},"");render()};
  face.addEventListener("click",()=>{if(dir!=="h")open()});
  face.addEventListener("keydown",e=>{if(e.key==="Enter")open()});
  face.addEventListener("touchstart",e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY;dx=0;dir=null;face.classList.add("drag")},{passive:true});
  face.addEventListener("touchmove",e=>{const mx=e.touches[0].clientX-x0,my=e.touches[0].clientY-y0;
    if(!dir&&(Math.abs(mx)>10||Math.abs(my)>10))dir=Math.abs(mx)>Math.abs(my)?"h":"v";
    if(dir!=="h")return;dx=mx;face.style.transform=`translateX(${dx}px)`;li.classList.toggle("go-right",dx>0);li.classList.toggle("go-left",dx<0)},{passive:true});
  face.addEventListener("touchend",()=>{face.classList.remove("drag");const j=jobsView().find(x=>x.id===id);
    if(dir==="h"&&Math.abs(dx)>90&&j){face.style.transform=`translateX(${dx>0?"110%":"-110%"})`;const to=dx>0?"Saved":"Skipped";
      if(stillMotion())setTimeout(()=>setStatus(j,to),160);
      else setTimeout(()=>{li.style.height=li.offsetHeight+"px";void li.offsetWidth;li.classList.add("leaving");li.style.height="0px";   // the gap closes, then the list updates
        setTimeout(()=>setStatus(j,to),200)},160)}
    else{face.style.transform="";li.classList.remove("go-right","go-left")}
    setTimeout(()=>{dir=null},50)})}

addEventListener("online",()=>{flush().then(()=>render()).catch(()=>{})});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&session&&(!D.loadedAt||Date.now()-new Date(D.loadedAt)>5*60e3))load()});
if("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").then(()=>remSubState()).catch(()=>{});
render();if(cfg&&session)load();

if(window.SkillIcons&&SkillIcons.watch)SkillIcons.watch(document.body);   // work-screen icons on headings, tabs and empty messages

/* fetching jobs from the phone (admins): the fetch itself runs on your PC, which has Eonova's fetchers. The phone asks
   through Supabase (request_fetch), your PC picks the ask up within about half a minute and reports its progress,
   shown here like the PC page's bar. When it's done the new jobs are already synced, so the list reloads. */
var RF=null,rfTimer=null,rfPrev="idle";   // var: the first render runs before this file finishes loading
const rfAge=t=>t?(Date.now()-Date.parse(t))/1000:1e9;
const rfN=(n,w)=>`${n} ${w}${n===1?"":"s"}`;
function rfState(){const r=RF;if(!r)return "idle";
  if(r.running)return "running";
  if(r.requested_at&&r.requested_at!==r.handled_at)return rfAge(r.requested_at)>90?"waiting":"asked";
  if(r.finished_at&&rfAge(r.finished_at)<600)return "done";
  return "idle"}
/* the button sits in the Jobs header next to refresh; what it's doing shows under the header only while there's news */
function rfBtnHtml(){const busy=["running","asked","waiting"].includes(rfState());
  return `<button class="iconbtn" id="rfGo"${busy?' disabled aria-busy="true"':""} aria-label="${busy?"Fetching new jobs":"Fetch new jobs"}">${ICON.fetch}<span>${busy?"Fetching":"Fetch"}</span></button>`}
function rfHtml(){if(isMember())return "";const s=rfState(),r=RF||{};let body="";
  if(s==="running"){const m=/^(\d+)\/(\d+)\s*(.*)$/.exec(r.progress||"");
    body=`<div class="meta" role="status">${m?`Checking ${esc(m[3])} (${m[1]} of ${m[2]})`:r.progress==="tech news"?"Getting tech news…":"Your PC is starting the fetch…"}</div>
      <div class="pbar" role="progressbar" aria-label="Fetch progress"${m?` aria-valuemin="0" aria-valuemax="${m[2]}" aria-valuenow="${m[1]}"`:""}><i style="width:${m?Math.max(4,Math.round(m[1]/m[2]*100)):4}%"></i></div>`}
  else if(s==="asked")body=`<div class="meta" role="status">Asked your PC. It starts within about 30 seconds.</div>`;
  else if(s==="waiting")body=`<div class="meta" role="status">Waiting for your PC: Eonova needs to be running on it. The fetch starts as soon as it is.</div>`;
  else if(s==="done"){const x=r.result||{},at=new Date(r.finished_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
    body=`<div class="meta" role="status">${x.error?`Fetch failed: ${esc(x.error)}`:`Done ${at}: ${rfN(x.new_jobs||0,"new job")} from ${x.seen||0} checked${x.errors?`, ${rfN(x.errors,"company")} had errors`.replace("companys","companies"):""}`}</div>`}
  return body}
function rfPaint(){const el=$("rfetch");if(el)el.innerHTML=rfHtml();const b=$("rfGo");if(b)b.outerHTML=rfBtnHtml()}
async function rfLoad(){clearTimeout(rfTimer);rfTimer=null;if(isMember()||!navigator.onLine)return;
  try{RF=((await rest("remote_fetch?select=*"))||[])[0]||null}catch(e){if(e instanceof AuthError)throw e;return}   // no table yet (older setup SQL): no button state
  const s=rfState();rfPaint();
  if(s==="done"&&["running","asked","waiting"].includes(rfPrev)){rfPrev=s;freshSince=Date.parse(RF.handled_at||RF.requested_at)||0;freshUntil=Date.now()+6000;load();return}   // the new jobs are synced: show them
  rfPrev=s;
  if(["running","asked","waiting"].includes(s))rfTimer=setTimeout(()=>{if(!document.hidden)rfLoad().catch(()=>{});else rfTimer=null},3000)}
document.addEventListener("click",async e=>{if(!e.target.closest("#rfGo"))return;
  if(!navigator.onLine){toast("You're offline: the fetch can be asked for once you're back online.");return}
  try{const at=await rest("rpc/request_fetch",{method:"POST",body:{}});RF={...(RF||{}),requested_at:at,running:false};rfPrev="asked";rfPaint();
    rfTimer=setTimeout(()=>rfLoad().catch(()=>{}),3000)}
  catch(err){toast("Couldn't ask your PC: "+err.message)}});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!rfTimer&&["running","asked","waiting"].includes(rfState()))rfLoad().catch(()=>{})});

/* ---------- motion, batch 2: small rewards and placeholders (all skipped with "reduce motion", the level-up note kept) ---------- */
/* placeholder cards with a shimmer while the first load runs */
function skeletonHtml(kind,n){const one=kind==="job"
  ?`<li class="job sk" aria-hidden="true"><div class="face"><i class="sk-b" style="width:44px;height:44px;border-radius:12px"></i><div><i class="sk-b" style="width:78%"></i><i class="sk-b" style="width:52%;margin-top:8px"></i></div><i class="sk-b" style="width:34px;height:22px;border-radius:99px"></i></div></li>`
  :`<div class="card sk" aria-hidden="true"><i class="sk-b" style="width:40%"></i><i class="sk-b" style="width:90%;margin-top:12px"></i><i class="sk-b" style="width:70%;margin-top:8px"></i></div>`;
  const all=Array(n).fill(one).join("");return `<p class="sr" role="status">Loading…</p>${kind==="job"?`<ul class="list">${all}</ul>`:all}`}
/* jobs that arrived with a fetch from the phone glow for a moment */
var freshSince=0,freshUntil=0;
function isFresh(j){return Date.now()<freshUntil&&j.found_at&&Date.parse(j.found_at)>=freshSince}
/* numbers count up when their screen opens */
function fxCountUp(root){if(!root||stillMotion())return;root.querySelectorAll("[data-count]").forEach(el=>{const to=+el.dataset.count;if(!(to>1))return;
  const t0=performance.now(),d=650;el.textContent="0";
  const step=t=>{const k=Math.min(1,(t-t0)/d);el.textContent=String(Math.round(to*(1-Math.pow(1-k,3))));if(k<1&&el.isConnected)requestAnimationFrame(step)};
  requestAnimationFrame(step)})}
/* a study item ticked done: the row glows and a check draws itself */
function fxDone(row){if(!row||stillMotion())return;row.classList.add("m-done");
  const c=document.createElement("span");c.className="m-check";c.setAttribute("aria-hidden","true");
  c.innerHTML='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';row.appendChild(c);setTimeout(()=>{c.remove();row.classList.remove("m-done")},1500)}
/* XP: when it goes up (anything you did, or what a sync brought), "+N XP" floats up from the Hero tab (or the middle);
   a new level gets a burst and a note */
var xpSeen=null,xpSig="";
function xpWatch(){if(!D.loadedAt||typeof gameOn!=="function"||!gameOn())return;
  const sig=queue.length+"|"+D.loadedAt+"|"+Object.values(D.prep||{}).reduce((n,t)=>n+Object.keys(t||{}).length,0);if(sig===xpSig)return;xpSig=sig;
  let g;try{g=gameState()}catch(e){return}if(!g)return;const prev=xpSeen;xpSeen={xp:g.xp,level:g.level};if(!prev)return;
  if(g.xp>prev.xp)fxXp(g.xp-prev.xp);if(g.level>prev.level)fxLevel(g.level)}
function fxAnchor(){const b=document.querySelector('nav.tabs [data-tab="hero"]');const r=b?b.getBoundingClientRect():null;
  return r?{x:r.left+r.width/2,y:r.top}:{x:innerWidth/2,y:innerHeight-120}}
function fxXp(n){if(stillMotion())return;const a=fxAnchor(),el=document.createElement("div");el.className="xpfloat";el.setAttribute("aria-hidden","true");
  el.textContent=`+${n} XP`;el.style.left=a.x+"px";el.style.top=a.y+"px";document.body.appendChild(el);setTimeout(()=>el.remove(),1300)}
function fxLevel(level){toast(`Level ${level}! Your hero grew stronger.`);if(stillMotion())return;
  const b=document.createElement("div");b.className="burst";b.setAttribute("aria-hidden","true");const a=fxAnchor();b.style.left=a.x+"px";b.style.top=a.y+"px";
  b.innerHTML=Array.from({length:12},(_,i)=>`<i style="--a:${i*30}deg;--d:${50+(i%3)*14}px"></i>`).join("");document.body.appendChild(b);setTimeout(()=>b.remove(),1000)}
