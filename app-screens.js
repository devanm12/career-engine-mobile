/* Eonova phone app: the screens: Jobs, Study, More and their drawers. Loaded in order by index.html; the files share one global scope. */
"use strict";
/* ---------- screens ---------- */
let tab="today",fStatus=LS.get("fstatus","active"),fQuery="",sortBy=LS.get("sort","score"),studyView=LS.get("sview","tracks");
let openJob=null,openTrack=null,pf={q:"",pattern:"",list:"",open:false};
/* the number on the app icon (installed app, iOS 16.4+ / Android): what needs you today, same count the reminders carry */
let badgeT=null;
function scheduleBadge(){if(!("setAppBadge" in navigator))return;clearTimeout(badgeT);
  badgeT=setTimeout(()=>{try{const n=session?Rem.badgeCount(remInput(),new Date()):0;(n?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(()=>{})}catch(e){}},700)}
/* ask the phone to keep this app's data (unsent edits, the last loaded copy) instead of clearing it when space is short */
let persistAsked=false;
function keepData(){if(persistAsked||!(navigator.storage&&navigator.storage.persist))return;persistAsked=true;
  navigator.storage.persisted().then(p=>p||navigator.storage.persist()).catch(()=>{})}
/* motion between screens. render() redraws the whole screen whenever anything changes (a sync, an edit), so
   animations are keyed to the *screen* changing, never to a redraw: switching tabs slides the new one in from its
   side, a detail screen slides in from the right, and closing one slides a copy of it away while the screen under it
   settles back. The DOM is always updated at once (nothing waits on an animation). Off with "reduce motion". */
let lastScreen=null,lastTabI=-1;const seenTabs=new Set();
const stillMotion=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;
function screenKey(){return tab+"|"+(openJob?"j"+openJob:openTrack?"t"+openTrack:openPrep?"p"+(openPrep.kind||"")+(openPrep.title||"")+(openPrep.review||""):"")}
function screenMotion(prev,next,tabs){if(prev==null||prev===next)return null;
  const [pt,ps]=prev.split("|"),[nt,ns]=next.split("|");
  if(ps&&ns&&ps!==ns)return "swap";if(ns&&ps!==ns)return "open";if(ps&&!ns)return "close";
  return tabs.indexOf(nt)>tabs.indexOf(pt)?"next":"prev"}
function animateScreen(mo,ghost,scrollTop,oldI,newI){
  if(!mo){}else if(mo==="open"){const s=document.querySelector(".sheet");if(s)s.classList.add("m-open")}
  else if(mo==="close"||mo==="swap"){   // close: the screen underneath eases back; swap: the next one (say the next review) comes in from the right
    if(mo==="close")$("main").classList.add("m-back");else{const s=document.querySelector(".sheet");if(s)s.classList.add("m-open")}
    if(ghost){ghost.className="sheet-ghost"+(mo==="swap"?" left":"");ghost.removeAttribute("id");ghost.querySelectorAll("[id]").forEach(x=>x.removeAttribute("id"));
      ghost.setAttribute("aria-hidden","true");ghost.inert=true;document.body.appendChild(ghost);ghost.scrollTop=scrollTop;
      const bye=()=>ghost.remove();ghost.addEventListener("animationend",bye,{once:true});setTimeout(bye,700)}}
  else $("main").classList.add(mo==="next"?"m-next":"m-prev");
  if(oldI>=0&&oldI!==newI){const ind=document.querySelector("nav.tabs .tind"),b=document.querySelector("nav.tabs button.on");
    if(ind){ind.style.transition="none";ind.style.transform=`translateX(${oldI*100}%)`;void ind.offsetWidth;ind.style.transition="";ind.style.transform=""}
    if(b)b.classList.add("pop")}}
function render(){const app=$("app");scheduleBadge();
  if(!cfg){app.innerHTML=setupHtml();bindSetup();return}
  if(!session){app.innerHTML=signInHtml();bindSignIn();return}
  if(session.must_change){app.innerHTML=newPasswordHtml();bindNewPassword();return}
  if(isMember()){D.meta=memberMeta();if(tab==="jobs")tab="today"}
  const keepScroll=openJob||openTrack||openPrep?null:scrollY;
  const tabs=[["today","Today"]].concat(isMember()?[]:[["jobs","Jobs"]]).concat([["study","Study"]]).concat(D.meta&&D.meta.prep&&gameOn()?[["hero","Hero"]]:[]).concat([["more","More"]]);
  const tabI=Math.max(0,tabs.findIndex(([k])=>k===tab)),key=screenKey(),mo=screenMotion(lastScreen,key,tabs.map(([k])=>k)),oldI=lastTabI;
  const oldSheet=mo==="close"||mo==="swap"?document.querySelector(".sheet"):null,oldTop=oldSheet?oldSheet.scrollTop:0;
  const firstTime=!!D.loadedAt&&!seenTabs.has(tab)&&!openJob&&!openTrack&&!openPrep;if(D.loadedAt)seenTabs.add(tab);
  lastScreen=key;lastTabI=tabI;resData();if(openTrack&&isMember()&&!obRow().opened)obSet({opened:true});if(!openTrack)Res.playing=null;Res.hold();
  app.innerHTML=`<header class="top"><div class="row"><h1>${{today:"Today",jobs:"Jobs",study:"Study",hero:"Hero"}[tab]||"More"}</h1>
      ${tab==="jobs"&&!isMember()&&!openJob?rfBtnHtml():""}<button class="iconbtn${loading?" spin":""}" id="refresh" aria-label="${loading?"Refreshing":"Refresh"}"${loading?' aria-busy="true"':""}>${ICON.sync}</button></div></header>
    <main id="main">${loadError?`<div class="banner">${esc(loadError)}</div>`:""}${lockHtml()}${tab==="today"?todayHtml():tab==="hero"?heroHtml():tab==="jobs"?jobsHtml():tab==="study"?studyHtml():moreHtml()}</main>
    <nav class="tabs" aria-label="Sections" style="--n:${tabs.length};--i:${tabI}"><i class="tind" aria-hidden="true"></i>${tabs.map(([k,l])=>`<button data-tab="${k}" class="${tab===k?"on":""}"${tab===k?' aria-current="page"':""}>${ICON[k]}${l}</button>`).join("")}</nav>
    ${openJob?jobSheet():""}${openTrack?trackSheet():""}${openPrep?prepSheet():""}${welcomeOn()?welcomeHtml():""}`;
  Res.restore();bindMain();if(keepScroll!=null)scrollTo(0,keepScroll);
  if(!stillMotion()){if(firstTime){$("main").classList.add("m-cascade");fxCountUp($("main"))}
    if(mo)animateScreen(firstTime&&(mo==="next"||mo==="prev")?null:mo,oldSheet,oldTop,oldI,tabI);
    if(mo==="open")fxCountUp(document.querySelector(".sheet"))}
  xpWatch()}

/* study link previews from the PC (prep/previews.py, sent with the meta): small images, so this phone asks no other
   site until you press play or open a link. phone/resources.js draws the cards. */
let resFrom=null;Res.onChange=()=>render();
function resData(){const raw=D&&D.meta&&D.meta.previews;if(raw===resFrom)return;resFrom=raw;const pv=raw||{};
  Res.set({videos:Object.fromEntries(Object.entries(pv.videos||{}).map(([u,v])=>[u,Object.assign({},v,{src:v.th||""})])),
    sites:Object.fromEntries(Object.entries(pv.sites||{}).map(([h,s])=>[h,{n:s.n,k:s.k,src:s.ic||""}]))})}

/* setup and sign-in */
function setupHtml(){return `<div class="auth"><img class="logo" src="icon-192.png" alt=""><h1>Connect to your data</h1>
  <p class="meta">Once, on this phone: your Supabase project URL and publishable key (Supabase → Project Settings → API Keys). They stay on this phone.</p>
  <form id="setup"><label class="field"><span>Project URL</span><input class="in" id="su" type="url" inputmode="url" autocomplete="off" required placeholder="https://xxxx.supabase.co"></label>
  <label class="field"><span>Publishable key</span><input class="in" id="sk" autocomplete="off" autocapitalize="off" spellcheck="false" required placeholder="sb_publishable_…"></label>
  <p class="err hide" id="serr"></p><button class="btn primary block">Continue</button></form>
  <p class="meta" style="margin-top:14px">Never the secret key here: that one stays on your PC.</p></div>`}
function bindSetup(){$("setup").onsubmit=e=>{e.preventDefault();const url=$("su").value.trim().replace(/\/+$/,""),key=$("sk").value.trim();
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)&&!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/\w+)?$/.test(url)){   /* localhost: Eonova's own tests */$("serr").textContent="The project URL looks like https://xxxx.supabase.co";$("serr").classList.remove("hide");return}
  if(/^sb_secret_/i.test(key)){$("serr").textContent="That's the secret key: use the publishable one.";$("serr").classList.remove("hide");return}
  cfg={url,key};LS.set("cfg",cfg);render()}}
function signInHtml(){return `<div class="auth"><img class="logo" src="icon-192.png" alt=""><h1>Sign in</h1><p class="meta">With your email and the password you were given. You stay signed in on this phone.</p>
  <form id="signin"><label class="field"><span>Email</span><input class="in" id="em" type="email" autocomplete="username" required value="${esc(invite.email)}"></label>
  <label class="field"><span>Password</span><input class="in" id="pw" type="password" autocomplete="current-password" required></label>
  <p class="err hide" id="err"></p><button class="btn primary block" id="sib">Sign in</button></form>
  <p class="meta" style="margin-top:12px">Forgot your password? Ask the person who added you: they can set a new one-time password.</p>
  <p style="margin-top:16px"><button class="btn block" id="reset">Use a different project</button></p></div>`}
/* first sign-in with a one-time password: choose your own (it's never shown to anyone, the owner included) */
function newPasswordHtml(){return `<div class="auth"><img class="logo" src="icon-192.png" alt=""><h1>Choose your password</h1>
  <p class="meta">You signed in with a one-time password. Choose your own: at least 8 characters.</p>
  <form id="newpw"><label class="field"><span>New password</span><input class="in" id="np1" type="password" autocomplete="new-password" minlength="8" required></label>
  <label class="field"><span>Again</span><input class="in" id="np2" type="password" autocomplete="new-password" minlength="8" required></label>
  <p class="err hide" id="nerr"></p><button class="btn primary block" id="npb">Save password</button></form></div>`}
function bindNewPassword(){$("newpw").onsubmit=async e=>{e.preventDefault();const a=$("np1").value,b=$("np2").value,err=m=>{$("nerr").textContent=m;$("nerr").classList.remove("hide")};
  if(a.length<8)return err("At least 8 characters.");if(a!==b)return err("The two don't match.");
  $("npb").disabled=true;
  try{const r=await fetch(cfg.url+"/auth/v1/user",{method:"PUT",headers:{apikey:cfg.key,Authorization:"Bearer "+await token(),"Content-Type":"application/json"},
        body:JSON.stringify({password:a,data:{must_change:false}})});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.msg||d.message||d.error_description||("HTTP "+r.status));
    session.must_change=false;LS.set("session",session);render();load()}
  catch(x){err("Couldn't save it: "+x.message)}finally{if($("npb"))$("npb").disabled=false}}}
function bindSignIn(){$("signin").onsubmit=async e=>{e.preventDefault();$("sib").disabled=true;$("err").classList.add("hide");
  try{await authCall("password",{email:$("em").value.trim(),password:$("pw").value});render();if(!stillMotion())$("app").classList.add("m-enter");load()}
  catch(err){$("err").textContent=err instanceof AuthError?err.message:"Can't reach Supabase. Check the connection and the project URL.";$("err").classList.remove("hide")}
  finally{if($("sib"))$("sib").disabled=false}};
  $("reset").onclick=()=>{cfg=null;LS.del("cfg");render()}}
function signOutLocal(){session=null;LS.del("session");LS.del("data");LS.del("queue");LS.del("timer");queue=[];D={jobs:[],prog:{},meta:{},loadedAt:null};openJob=openTrack=openPrep=null;render()}

/* jobs */
function filtered(){const q=fQuery.toLowerCase();let js=jobsView();
  js=js.filter(j=>fStatus==="active"?ACTIVE.includes(j.status)&&!j.closed_at:fStatus==="all"?true:fStatus==="due"?j.follow_up&&j.follow_up<=today()&&ACTIVE.includes(j.status):j.status===fStatus);
  if(q)js=js.filter(j=>[j.title,j.company,j.location_raw].join(" ").toLowerCase().includes(q));
  js.sort(sortBy==="new"?(a,b)=>String(b.found_at).localeCompare(String(a.found_at)):sortBy==="posted"?(a,b)=>String(b.posted_at||"").localeCompare(String(a.posted_at||"")):(a,b)=>b.score-a.score);
  const groups=new Map();for(const j of js){const k=simKey(j);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(j)}
  return [...groups.values()]}
function counts(){const js=jobsView(),u=a=>new Set(a.map(simKey)).size;
  return {active:u(js.filter(j=>ACTIVE.includes(j.status)&&!j.closed_at)),due:u(js.filter(j=>j.follow_up&&j.follow_up<=today()&&ACTIVE.includes(j.status))),
    all:u(js),...Object.fromEntries(STATUSES.map(s=>[s,u(js.filter(j=>j.status===s))]))}}
function jobsHtml(){if(!D.loadedAt&&loading)return skeletonHtml("job",6);
  return `${isMember()?"":`<div class="rfetch" id="rfetch">${rfHtml()}</div>`}<div class="search">${ICON.search}<input class="in" id="q" type="search" placeholder="Search title or company" value="${esc(fQuery)}" aria-label="Search jobs"></div>
  <div id="jobsRes">${jobsResHtml()}</div>`}
/* everything under the search box: redrawn on its own while you type, so the box keeps its focus and the page stays smooth */
function jobsResHtml(){const c=counts(),gs=filtered(),shown=gs.slice(0,250);
  const chip=(k,l)=>c[k]||fStatus===k?`<button class="chip ${fStatus===k?"on":""}" data-f="${k}">${l}<b>${c[k]||0}</b></button>`:"";
  return `<div class="chips" role="group" aria-label="Status">${chip("active","Active")}${chip("due","Follow up")}${chip("New","New")}${chip("Saved","Saved")}${chip("Applied","Applied")}${chip("Interview","Interview")}${chip("Offer","Offer")}${chip("Skipped","Skipped")}${chip("Rejected","Rejected")}${chip("all","All")}</div>
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span class="meta" style="flex:1">${gs.length} jobs${gs.length>shown.length?`, first ${shown.length}`:""}</span>
    <select class="in" id="sort" style="width:auto;min-height:36px;padding:4px 8px;font-size:14px" aria-label="Sort"><option value="score" ${sortBy==="score"?"selected":""}>Best match</option><option value="new" ${sortBy==="new"?"selected":""}>Newest found</option><option value="posted" ${sortBy==="posted"?"selected":""}>Newest posted</option></select></div>
  ${jsTopHtml()}
  ${shown.length?`<p class="hint">Swipe right to save, left to skip. Tap for details.</p><ul class="list">${shown.map(g=>jobCard(g)).join("")}</ul>`
    :`<div class="empty"><b>No jobs here</b>${D.loadedAt?"Try another filter.":"Pull the list with the refresh button."}</div>`}`}
function jobCard(g){const j=g[0],due=j.follow_up&&j.follow_up<=today()&&ACTIVE.includes(j.status);
  return `<li class="job${isFresh(j)?" fresh":""}" data-id="${j.id}"><div class="act"><span class="l">Skip</span><span class="r">Save</span></div>
    <div class="face" role="button" tabindex="0" aria-label="${esc(j.title)} at ${esc(j.company)}">${clogo(j.company,44,true)}
    <div><div class="t">${esc(j.title)}</div><div class="s">${esc(j.company)} · ${esc(CITY[j.city]||j.city||"City not stated")}${modeText(j)?" · "+esc(modeText(j)):""}</div>
    <div class="tags">${j.status!=="New"?`<span class="tag ${j.status==="Skipped"||j.status==="Rejected"?"bad":j.status==="Offer"?"ok":"info"}">${esc(j.status)}</span>`:""}
      ${j.salary_flag==="listed"&&j.salary_text?`<span class="tag ok">${esc(j.salary_text)}</span>`:""}${due?`<span class="tag warn">Follow up ${esc(fmtDate(j.follow_up))}</span>`:""}
      ${g.length>1?`<span class="tag">+${g.length-1} similar</span>`:""}${j.closed_at?`<span class="tag bad">No longer listed</span>`:""}</div></div>
    <div class="score pill ${band(j.score)}" role="img" aria-label="Match score ${j.score} of ${scoreMax()}">${j.score}</div></div></li>`}
function setStatus(j,status){const prev=j.status;edit("job",j.id,"status",status);
  toast(`${j.title.slice(0,32)}: ${status}`,"Undo",()=>edit("job",j.id,"status",prev))}
/* salary searches for comparable roles (same as the PC dashboard): the title without levels, team names or ids */
function payRole(t){return String(t||"").replace(/\(.*?\)|\[.*?\]/g," ").split(/[,|–—]| - /)[0]
  .replace(/\b(senior|sr\.?|staff|lead|principal|junior|jr\.?|[iv]{1,3}|\d)\b/gi," ").replace(/\s+/g," ").trim()||"software engineer"}
function payLinks(j){const role=payRole(j.title),co=j.company,city=j.city&&j.city!=="remote"&&j.city!=="other"?(CITY[j.city]||j.city):"India";
  const g=(site,q)=>"https://www.google.com/search?q="+encodeURIComponent(`site:${site} ${q}`);
  const L=[["Glassdoor","https://www.glassdoor.co.in/Search/results.htm?keyword="+encodeURIComponent(`${co} ${role} salary`)],
    ["AmbitionBox",g("ambitionbox.com",`${co} ${role} salary ${city}`)],["Levels.fyi",g("levels.fyi",`${co} ${role} ${city}`)]];
  return `<p class="meta" style="margin:0 0 6px">Pay at ${esc(co)} for “${esc(role)}”:</p>
    <div class="tags" style="margin-bottom:14px">${L.map(([n,u])=>`<a class="tag info" style="padding:6px 10px;font-size:13.5px;text-decoration:none" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${n} ↗</a>`).join("")}</div>`}
let descCache={};
function jobSheet(){const j=jobsView().find(x=>x.id===openJob);if(!j){openJob=null;return ""}
  const sims=jobsView().filter(x=>x.id!==j.id&&simKey(x)===simKey(j)),ivs=ivsOf(j),d=descCache[j.id];
  return `<div class="sheet" id="sheet" role="dialog" aria-label="${esc(j.title)}"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button>
    <h1 style="font-size:17px;display:flex;align-items:center;gap:2px">${clogo(j.company,22)}${esc(j.company)}</h1><div class="score ${band(j.score)}" title="Match score ${j.score} of ${scoreMax()}">${j.score}</div></div></header>
  <main><h2 style="margin:0 0 6px;font-size:19px;line-height:1.3;overflow-wrap:anywhere">${esc(j.title)}</h2>
    <p class="meta" style="margin:0 0 10px">${esc(j.location_raw||"")}</p>
    <div class="tags" style="margin-bottom:12px"><span class="tag">${esc(CITY[j.city]||j.city||"City not stated")}</span>${modeText(j)?`<span class="tag">${esc(modeText(j))}</span>`:""}
      <span class="tag ${j.salary_flag==="listed"?"ok":""}">${j.salary_flag==="listed"?esc(j.salary_text):"Pay not listed"}</span>${j.posted_at?`<span class="tag">Posted ${esc(fmtDate(j.posted_at))}</span>`:""}${jsBadges(j)}</div>
    ${payLinks(j)}
    ${j.url?`<a class="btn primary block" href="${esc(j.apply_url||j.url)}" target="_blank" rel="noopener" style="margin-bottom:14px">Open posting ↗</a>`:""}
    <div class="card"><h3>Status</h3><div class="seg" role="group" aria-label="Status">${STATUSES.map(s=>`<button data-st="${s}" class="${j.status===s?"on":""}" aria-pressed="${j.status===s}">${s}</button>`).join("")}</div>
      ${/^Filter: /.test(j.skip_reason||"")?`<p class="meta" style="margin:10px 0 0">Skipped by the job filter: ${esc(j.skip_reason.slice(8))}</p>`:""}
      ${j.status==="Skipped"?`<p class="meta" style="margin:10px 0 6px">Why you skipped it</p><div class="seg">${SKIP_REASONS.map(r=>`<button data-skip="${esc(r)}" class="${j.skip_reason===r?"on":""}">${esc(r)}</button>`).join("")}</div>`:""}
      ${j.status==="Rejected"?`<p class="meta" style="margin:10px 0 6px">Why (optional)</p><div class="seg" style="flex-wrap:wrap">${JobSearch.REJECT_REASONS.map(r=>`<button data-skip="${esc(r)}" class="${j.skip_reason===r?"on":""}">${esc(r)}</button>`).join("")}</div>`:""}</div>
    <div class="card"><div class="kv"><label class="field" style="margin:0"><span>Follow up on</span><input class="in" type="date" id="fu" value="${esc((j.follow_up||"").slice(0,10))}"></label>
      <label class="field" style="margin:0"><span>Pay estimate (LPA)</span><input class="in" type="number" inputmode="decimal" min="0" step="0.5" id="pe" value="${esc(j.pay_estimate_lpa??"")}"></label></div>
      <button class="btn" id="fu7" style="margin-top:10px">Follow up in a week</button></div>
    <div class="card"><h3 style="display:flex;align-items:center">Interviews<button class="btn" id="ivAdd" style="margin-left:auto;min-height:36px">+ Add</button></h3>
      ${ivs.length?ivs.map((iv,i)=>`<div class="iv" data-iv="${i}"><div class="kv"><label class="field"><span>When</span><input class="in" type="datetime-local" data-k="at" value="${esc((iv.at||"").slice(0,16))}"></label>
        <label class="field"><span>Round</span><input class="in" data-k="round" value="${esc(iv.round||"")}" placeholder="DSA, system design…"></label></div>
        <div class="kv"><label class="field"><span>Kind of round</span><select class="in" data-k="type">${["",...Today.ROUND_TYPES].map(t=>`<option value="${t}" ${(iv.type||"")===t?"selected":""}>${t||"Kind of round…"}</option>`).join("")}</select></label>
        <label class="field"><span>Result</span><select class="in" data-k="result">${["","waiting","passed","failed","withdrew"].map(t=>`<option value="${t}" ${(iv.result||"")===t?"selected":""}>${t||"Result…"}</option>`).join("")}</select></label></div>
        <label class="field"><span>With</span><input class="in" data-k="with" value="${esc(iv.with||"")}"></label>
        <label class="field"><span>Prep notes</span><textarea class="in" data-k="notes">${esc(iv.notes||"")}</textarea></label>
        <div style="display:flex;gap:8px"><button class="btn danger" data-ivrm="${i}">Remove</button>${iv.at?`<button class="btn" data-ivcal="${i}">Add to calendar</button>`:""}</div></div>`).join(""):`<p class="meta" style="margin:0">None yet.</p>`}
      ${j.follow_up?`<button class="btn block" data-fucal="1" style="margin-top:8px">Follow-up date to calendar</button>`:""}</div>
    ${briefP(j)}
    ${reasonsOf(j).length?`<div class="card"><h3>Why it matched</h3><div class="tags">${reasonsOf(j).map(r=>`<span class="tag">${esc(r)}</span>`).join("")}</div></div>`:""}
    ${sims.length?`<div class="card"><h3>${sims.length} similar posting${sims.length>1?"s":""}</h3>${sims.map(s=>`<p style="margin:6px 0"><a href="${esc(s.apply_url||s.url)}" target="_blank" rel="noopener">${esc(s.location_raw||s.title)}</a> <span class="meta">${esc(s.status)}</span></p>`).join("")}</div>`:""}
    <div class="card"><h3>Description</h3><div class="desc" id="desc">${d===undefined?'<span class="meta">Loading…</span>':esc(d||"(none)")}</div></div></main></div>`}
function ivCollect(){return [...document.querySelectorAll("#sheet .iv")].map(b=>{const o={};b.querySelectorAll("[data-k]").forEach(i=>o[i.dataset.k]=i.value);return o})}
async function loadDesc(id){if(descCache[id]!==undefined)return;try{const r=await rest("jobs?id=eq."+id+"&select=description");descCache[id]=(r[0]||{}).description||""}
  catch(e){descCache[id]=navigator.onLine?"(couldn't load the description)":"(offline: the description loads when you're back online)"}
  if(openJob===id&&$("desc"))$("desc").textContent=descCache[id]||"(none)"}

/* study */
function studyHtml(){const st=(D.meta||{}).study;if(!st)return `<div class="empty"><b>No study data yet</b>${isMember()?"Pull down to refresh.":"It arrives with the PC's next sync."}</div>`;
  const tree=D.meta.prep&&gameOn()?`<button class="chip tree" id="goTree">Skill tree →</button>`:"";
  const views=[["tracks","Tracks"],["problems","Problems"]].concat(isMember()&&!(st.companies||[]).length?[]:[["companies","Company prep"]]).concat((D.meta.prep||{}).readiness?[["readiness","Readiness"],["questions","Questions"],["projects","Projects"],["stories","Stories"],["interviews","Interviews"],["library","Library"]]:[]).concat((D.meta.prep||{}).offers?[["offers","Offers"]]:[]).concat(D.meta.news?[["news","News"]]:[]);
  const seg=(studyView==="tracks"&&!sQ?obTip("study"):"")+(obStudyChips(views,tree)||`<div class="chips" role="group" aria-label="Study views">${tree}${views.map(([k,l])=>`<button class="chip ${studyView===k?"on":""}" data-sv="${k}">${l}</button>`).join("")}</div>`);
  const lib={readiness:readinessP,questions:questionsP,projects:projectsP,stories:storiesP,interviews:interviewsP,library:libraryP,news:D.meta.news?newsP:null,offers:(D.meta.prep||{}).offers?offersP:null}[studyView];
  const box=`<input class="in" type="search" id="sSearch" placeholder="Search all study content" aria-label="Search all study content: topics, items, guides and questions" autocomplete="off" value="${esc(sQ)}" style="margin-bottom:12px">`;
  return seg+box+`<div id="sRes">${sQ?sResHtml():lib?lib():studyView==="problems"?problemsHtml(st):studyView==="companies"?companiesHtml(st):tracksHtml(st)}</div>`}
/* search across all study content: the index ships with the app (search.json, the curriculum only), matched by today.js
   searchStudy like on the PC, so it works offline */
let SIDX=null,sQ="",sTimer=null;
const S_KIND={topic:"Topic",item:"Item",guide:"Guide",q:"Review question",quiz:"Quiz question",pool:"Practice question"};
function loadSIdx(){return SIDX||(SIDX=fetch("search.json").then(r=>r.ok?r.json():{e:[],topics:{}}).catch(()=>{SIDX=null;return {e:[],topics:{}}}))}
function hlP(text,q){let h=esc(text);for(const w of q.toLowerCase().split(/\s+/).filter(w=>w.length>=2||/\d/.test(w)))
  h=h.replace(new RegExp("("+esc(w).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+")(?![^<]*>)","gi"),"<mark class=\"hs\">$1</mark>");return h}
function sResHtml(){if(!SIDX||typeof SIDX.then==="function")return `<div class="empty">Loading…</div>`;
  const res=Today.searchStudy(SIDX,sQ,{perTopic:5});
  if(!res.length)return `<div class="empty"><b>Nothing found</b>Every word has to appear. Try fewer or shorter words.</div>`;
  return res.map(g=>`<div class="card"><h3 style="margin-bottom:2px">${esc(g.title)}</h3><p class="meta" style="margin:0 0 6px">${esc(g.trackTitle)} · ${g.total} match${g.total===1?"":"es"}</p>
    ${g.hits.map(h=>`<button class="shit" data-sjump="${esc(g.track)}" data-stopic="${esc(g.topic)}" data-sitem="${esc(h.item)}"><span class="tag">${S_KIND[h.kind]}</span><span>${hlP(Today.searchSnippet(h.text,sQ,140),sQ)}</span></button>`).join("")}</div>`).join("")}
function bindSearch(){const b=$("sSearch");if(!b)return;
  b.oninput=()=>{clearTimeout(sTimer);sTimer=setTimeout(async()=>{const was=!!sQ;sQ=b.value.trim();
    if(!sQ){if(was){render();const x=$("sSearch");if(x)x.focus()}return}
    if(!SIDX||typeof SIDX.then==="function"){$("sRes").innerHTML=sResHtml();SIDX=await loadSIdx()}
    $("sRes").innerHTML=sResHtml();bindSRes()},160)};
  bindSRes()}
function bindSRes(){document.querySelectorAll("[data-sjump]").forEach(x=>x.onclick=()=>{openTrack=x.dataset.sjump;sQ="";history.pushState({s:1},"");render();
  const it=x.dataset.sitem,el=(it&&document.querySelector(`#sheet select[data-item="${CSS.escape(it)}"]`)?.closest(".row2"))||document.querySelector(`#sheet [data-topic="${CSS.escape(x.dataset.stopic)}"]`);
  if(el){el.scrollIntoView({block:"center"});el.classList.add("flash");setTimeout(()=>el.classList.remove("flash"),1700)}})}
function trackProgress(t,p,st){let ids=t.topics.flatMap(x=>x.items.map(i=>i.item));
  if(t.id==="dsa")ids=ids.concat(st.problems.filter(x=>(x.lists||[]).includes("NeetCode 150")).map(x=>"lc:"+x.slug));
  const done=ids.filter(i=>isDone(p,i)).length;return {done,total:ids.length,pct:ids.length?done/ids.length:0}}
function tracksHtml(st){const p=progView(),fc=st.for_companies||[];
  return (fc.length?`<div class="card"><h3>For your companies</h3>${fc.map(c=>`<button class="row2" data-track="${esc(c.track)}" style="width:100%;text-align:left;background:none;border:0;padding:6px 0;color:inherit"><div class="grow"><div>${esc(c.title)}</div><div class="meta">${esc(c.companies.join(", "))} · ${c.jobs} job${c.jobs>1?"s":""} · ${c.done} of ${c.total} done</div></div></button>`).join("")}</div>`:"")+st.tracks.map((t,i)=>{const g=trackProgress(t,p,st);return `<button class="card" data-track="${esc(t.id)}" style="display:block;width:100%;text-align:left">
    <div style="display:flex;gap:8px"><b style="flex:1">${esc(t.title)}${obStartBadge(i)}</b><span class="meta">${g.done}/${g.total}</span></div><div class="bar"><i style="--p:${Math.round(g.pct*100)}%"></i></div></button>`}).join("")}
/* on a phone: videos and readable pages first; coding sites (LeetCode) are left for the PC */
const CODING=/(^|\.)(leetcode\.com|hackerrank\.com|codeforces\.com|codechef\.com)$/i;
function mobileLinks(links){const ok=(links||[]).filter(([,u])=>{try{return !CODING.test(new URL(u).hostname)}catch(e){return false}});
  return ok.sort((a,b)=>(/youtube\.com|youtu\.be/.test(b[1])?1:0)-(/youtube\.com|youtu\.be/.test(a[1])?1:0))}
function trackSheet(){const st=(D.meta||{}).study,t=st&&st.tracks.find(x=>x.id===openTrack);if(!t){openTrack=null;return ""}
  const p=progView(),g=trackProgress(t,p,st),opts=["not started","in progress","done","needs revision"];
  return `<div class="sheet" id="sheet" role="dialog" aria-label="${esc(t.title)}"><header class="top"><div class="row"><button class="iconbtn" id="close" aria-label="Back">${ICON.back}</button><h1 style="font-size:17px">${esc(t.title)}</h1><span class="meta">${g.done}/${g.total}</span></div></header>
  <main><div class="bar" style="margin-bottom:14px"><i style="--p:${Math.round(g.pct*100)}%"></i></div>
  ${t.id==="dsa"?`<p class="meta">Includes the NeetCode 150: tick them under Problems.</p>`:""}
  ${t.topics.map(top=>`<div class="card" data-topic="${esc(top.key||"")}"><h3>${esc(top.title)}${top.mode==="read"?` <span class="tag" title="Knowledge rather than skill: reading or watching moves it on, with a recall check a week later">Reading is enough</span>`:""}${top.stale?` <span class="tag">Due a refresh</span>`:""}</h3>
    ${poolTopics().has(top.key)?`<button class="btn block" style="margin-bottom:8px" data-tquiz="${esc(top.key)}" data-ttitle="${esc(top.title)}">Quiz me: 10 new practice questions</button>`:""}
    ${(top.watch||[]).length?`<div class="res-grid">${top.watch.map(([n,u])=>Res.card(n,u)).join("")}</div>`:""}
    ${top.items.length?top.items.map(it=>{const s=(p[it.item]||{}).status||"not started",ls=mobileLinks(it.links);return `<div class="row2 ritem"><div class="grow"><div>${esc(it.title)}${it.minutes?` <span class="meta">· ${it.minutes} min</span>`:""}</div>
    ${!ls.length&&(it.links||[]).length?`<div class="meta">Practice on ${isMember()?"a computer":"your PC"}</div>`:""}${it.guide?Fig.guide(it.guide):""}</div>
    <select class="in" data-item="${esc(it.item)}" aria-label="Status of ${esc(it.title)}" style="min-height:40px;padding:6px 8px;font-size:14px">${opts.map(o=>`<option ${o===s?"selected":""}>${o}</option>`).join("")}</select>
    ${ls.length?`<div class="res-list">${ls.map(([n,u])=>Res.card(n,u)).join("")}</div>`:""}</div>`}).join(""):`<p class="meta">Nothing here.</p>`}</div>`).join("")}</main></div>`}
function problemsHtml(st){const p=progView(),q=pf.q.toLowerCase();let ps=st.problems;
  if(pf.pattern)ps=ps.filter(x=>x.pattern===pf.pattern);
  if(pf.list){const [k,v]=pf.list.split(":");ps=ps.filter(x=>k==="c"?(x.companies||[]).includes(v):(x.lists||[]).includes(v))}
  if(pf.open)ps=ps.filter(x=>!isDone(p,"lc:"+x.slug));if(q)ps=ps.filter(x=>x.title.toLowerCase().includes(q));
  const pats=[...new Set(st.problems.map(x=>x.pattern).filter(Boolean))],shown=ps.slice(0,200);
  return `<div class="search">${ICON.search}<input class="in" id="pq" type="search" placeholder="Search problems" value="${esc(pf.q)}" aria-label="Search problems"></div>
  <div class="filters"><select class="in" id="pp" aria-label="Pattern"><option value="">All patterns</option>${pats.map(x=>`<option ${x===pf.pattern?"selected":""}>${esc(x)}</option>`).join("")}</select>
    <select class="in" id="pl" aria-label="List"><option value="">All lists</option>${["NeetCode 150","Blind 75"].map(l=>`<option value="l:${l}" ${pf.list==="l:"+l?"selected":""}>${l}</option>`).join("")}
      ${st.companies.length?`<optgroup label="Asked at">${st.companies.map(c=>`<option value="c:${esc(c.company)}" ${pf.list==="c:"+c.company?"selected":""}>${esc(c.company)}</option>`).join("")}</optgroup>`:""}</select></div>
  <label class="row2" style="min-height:44px;border:0"><input type="checkbox" class="check" id="po" ${pf.open?"checked":""}><span>Not solved only</span></label>
  <p class="meta">${ps.length} problems · ${ps.filter(x=>isDone(p,"lc:"+x.slug)).length} solved${ps.length>shown.length?` · first ${shown.length} shown`:""}</p>
  ${(()=>{const row=x=>{const d=isDone(p,"lc:"+x.slug);return `<label class="row2 problem ${d?"done":""}"><input type="checkbox" class="check" data-prob="${esc(x.slug)}" ${d?"checked":""} aria-label="Solved ${esc(x.title)}">
    <div class="grow"><div>${esc(x.title)}</div><div class="meta">${esc(x.difficulty||"")}${x.pattern?" · "+esc(x.pattern):""}${(x.companies||[]).length?" · "+esc(x.companies.slice(0,3).join(", "))+(x.companies.length>3?" +"+(x.companies.length-3):""):""}</div></div>
    ${x.video?`<a class="btn" style="min-height:36px;padding:0 10px" href="${esc(x.video)}" target="_blank" rel="noopener" aria-label="NeetCode video: ${esc(x.title)}">▶ Video</a>`
      :`<a class="btn" style="min-height:36px;padding:0 10px" href="https://www.youtube.com/results?search_query=${encodeURIComponent("leetcode "+x.title+" explained")}" target="_blank" rel="noopener" aria-label="Search YouTube for ${esc(x.title)}">▶ Search</a>`}</label>`};
    /* members: grouped by pattern, each group folded, until they search or pick a pattern */
    if(isMember()&&!q&&!pf.pattern&&ps.length)return obGroups("p",pats.concat([""]).map(pt=>{const xs=ps.filter(x=>(x.pattern||"")===pt);
      return xs.length&&{k:pt||"other",t:pt||"Other",sub:`${xs.filter(x=>isDone(p,"lc:"+x.slug)).length} of ${xs.length} solved`,body:`<div class="card" style="padding:4px 14px">${xs.map(row).join("")}</div>`}}));
    return `<div class="card" style="padding:4px 14px">${shown.map(row).join("")||'<p class="meta">No problems match.</p>'}</div>`})()}
  <p class="meta">Videos: NeetCode's explanation of each problem. Problems only on a company's list open a YouTube search instead. Solve them on ${isMember()?"LeetCode, on a computer":"your PC"}; tick them here.</p>`}
function companiesHtml(st){const p=progView();
  if(!st.companies.length)return `<div class="empty"><b>No company lists yet</b>${isMember()?"None for you yet.":"Download them in the Study tab on your PC."}</div>`;
  return st.companies.slice().sort((a,b)=>b.jobs-a.jobs).map(c=>{const st2=(D.meta.study.problems||[]).filter(x=>(x.companies||[]).includes(c.company));
    const solved=st2.filter(x=>isDone(p,"lc:"+x.slug)).length,tot=st2.length||c.total;
    return `<button class="card" data-comp="${esc(c.company)}" style="display:block;width:100%;text-align:left"><div style="display:flex;gap:8px"><b style="flex:1">${esc(c.company)}</b><span class="meta">${c.jobs} jobs</span></div>
      <div class="meta">${solved} of ${tot} recent questions solved${c.points?` · +${c.points}`:""}</div><div class="bar"><i style="--p:${tot?Math.round(solved/tot*100):0}%"></i></div></button>`}).join("")}

/* more */
function moreHtml(){const info=(D.meta||{}).info||{};
  return `${obTip("more")}<div class="card"><h3>Signed in</h3><p style="margin:0;overflow-wrap:anywhere">${esc(session.email||"")}</p></div>${obMoreCard()}
  <div class="card"><h3>Data</h3><p class="meta" style="margin:0 0 4px">${isMember()?"":`Your PC last synced ${esc(info.synced_at?ago(info.synced_at):"never")}. `}This phone loaded ${esc(D.loadedAt?ago(D.loadedAt):"nothing yet")}.</p>
    <p class="meta" style="margin:0">${queue.length?`${queue.length} edit${queue.length===1?"":"s"} not sent yet (offline): they go up when you're back online.`:isMember()?"Your edits are saved straight to the cloud.":"Your edits are saved straight to the cloud and show on your PC at its next sync."}</p>
    <button class="btn block" id="reload" style="margin-top:10px">Reload from the cloud</button></div>
  <div class="card"><h3>Theme</h3><div class="seg" role="group" aria-label="Theme">${[["system","System"],["dark","Dark"],["light","Light"]].map(([k,l])=>`<button data-theme-set="${k}" class="${theme===k?"on":""}" aria-pressed="${theme===k}">${l}</button>`).join("")}</div>
    <p class="meta" style="margin:8px 0 0">System follows your phone's light or dark setting.</p></div>
  ${D.meta&&D.meta.prep?`<div class="card"><h3>Game</h3><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" class="check" id="gameOn" ${gameOn()?"checked":""}> Game on</label>
    <label class="field" style="margin-top:8px"><span>Your hero</span><select class="in" id="heroLook"><option value="f" ${gameRow().look==="m"?"":"selected"}>Female</option><option value="m" ${gameRow().look==="m"?"selected":""}>Male</option></select></label>
    <label style="display:flex;gap:10px;align-items:center;margin-top:8px"><input type="checkbox" class="check" id="soundOn" ${Game.sound.on()?"checked":""}> Sound effects (this phone)</label>
    <p class="meta" style="margin:8px 0 0">Off hides the hero, coins and streaks${isMember()?"":" here and on your PC"}. It keeps counting meanwhile.</p></div>`:""}
  ${resultsCard()}${jsSettingsCard()}
  ${D.meta&&D.meta.prep?remindersCard():""}
  <div class="card"><h3>Install</h3><p class="meta" style="margin:0">iPhone: Safari → Share → Add to Home Screen. Android: Chrome menu → Install app.</p></div>
  <button class="btn danger block" id="signout">Sign out</button>`}
