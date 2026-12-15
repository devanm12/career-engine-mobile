/* Eonova phone app: storage, theme, Supabase sign-in and REST, the data and its offline edits, small helpers. Loaded in order by index.html; the files share one global scope. */
"use strict";
/* ---------- storage (this phone only) ---------- */
const LS={get(k,d){try{const v=localStorage.getItem("ja."+k);return v==null?d:JSON.parse(v)}catch(e){return d}},
  set(k,v){try{localStorage.setItem("ja."+k,JSON.stringify(v))}catch(e){}},del(k){try{localStorage.removeItem("ja."+k)}catch(e){}}};
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ICON={hero:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 10a6 6 0 0 1 12 0v4a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M9 11h6M9 20h6"/></svg>',
  today:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
  search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  jobs:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/></svg>',
  study:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M9 7h6"/></svg>',
  more:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
  sync:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>',
  fetch:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 19h14"/></svg>'};
const STATUSES=["New","Saved","Prepared","Applied","Interview","Offer","Rejected","Skipped"];
const ACTIVE=["New","Saved","Prepared","Applied","Interview"];
const SKIP_REASONS=["Too senior","Wrong stack","Not this company","Location","Pay","Other"];
const CITY={bangalore:"Bengaluru",hyderabad:"Hyderabad",chennai:"Chennai",pune:"Pune",mumbai:"Mumbai",delhi_ncr:"Delhi NCR",remote:"Remote India"};
const LIST_COLS="id,company,company_type,title,city,location_raw,work_mode,office_days,salary_text,salary_flag,pay_estimate_lpa,url,apply_url,score,reasons,status,skip_reason,follow_up,interviews,found_at,applied_at,posted_at,closed_at,updated_at";

/* ---------- theme: System (default), Dark or Light ---------- */
let theme=LS.get("theme","system");
function applyTheme(){const r=document.documentElement;if(theme==="system")r.removeAttribute("data-theme");else r.setAttribute("data-theme",theme);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m=>{if(!m.dataset.orig)m.dataset.orig=m.content;
    m.content=theme==="dark"?"#141311":theme==="light"?"#f5f4f0":m.dataset.orig})}
applyTheme();

/* ---------- Supabase: sign-in and REST, with the publishable key and your login ---------- */
let cfg=LS.get("cfg",null),session=LS.get("session",null);
/* the link the owner's PC gives a new person (Settings → People): the project's address and publishable key (both
   public), and their email, so they only type the one-time password */
const invite=(()=>{const q=new URLSearchParams(location.search),url=q.get("sb"),key=q.get("k");
  if(url&&key&&/^https:\/\/[a-z0-9-]+\.supabase\.co$|^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/\w+)?$/i.test(url)&&!/^sb_secret_/i.test(key)){
    if(!cfg||cfg.url!==url){cfg={url,key};LS.set("cfg",cfg)}}
  const e=q.get("e")||"";if(q.has("sb"))history.replaceState(null,"",location.pathname);return {email:e}})();
class AuthError extends Error{}
async function authCall(grant,body){
  const r=await fetch(cfg.url+"/auth/v1/token?grant_type="+grant,{method:"POST",headers:{apikey:cfg.key,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new AuthError(d.error_description||d.msg||d.message||("Sign-in failed (HTTP "+r.status+")"));
  session={access_token:d.access_token,refresh_token:d.refresh_token,expires_at:Date.now()+(d.expires_in||3600)*1000,email:(d.user||{}).email||"",
           must_change:!!(((d.user||{}).user_metadata||{}).must_change)};
  LS.set("session",session);return session}
async function token(){
  if(!session)throw new AuthError("Signed out");
  if(Date.now()>session.expires_at-60e3){const email=session.email;await authCall("refresh_token",{refresh_token:session.refresh_token});
    if(!session.email){session.email=email;LS.set("session",session)}}
  return session.access_token}
async function rest(path,opt={}){
  const go=async()=>fetch(cfg.url+"/rest/v1/"+path,{method:opt.method||"GET",body:opt.body?JSON.stringify(opt.body):undefined,
    headers:{apikey:cfg.key,Authorization:"Bearer "+await token(),"Content-Type":"application/json",...(opt.headers||{})}});
  let r=await go();
  if(r.status===401&&session){session.expires_at=0;r=await go()}
  if(r.status===401)throw new AuthError("Your sign-in has ended. Sign in again.");
  if(!r.ok){const t=await r.text();throw new Error("Supabase: HTTP "+r.status+" "+t.slice(0,160))}
  const t=await r.text();return t?JSON.parse(t):null}
async function restAll(path){/* Supabase returns at most 1000 rows per request */
  const out=[];for(let from=0;;from+=1000){const rows=await rest(path,{headers:{"Range-Unit":"items",Range:`${from}-${from+999}`}});
    out.push(...rows);if(rows.length<1000)return out}}

/* ---------- data: the main copy (Supabase) + your edits not sent yet (offline) ---------- */
let D=LS.get("data",{jobs:[],prog:{},meta:{},loadedAt:null});
let queue=LS.get("queue",[]);          // edits made here, not yet sent to Supabase (offline)
let loading=false,loadError="";
/* meta and shared are large (study plan, logos, link previews) and rarely change: ask for each part's time first, then
   fetch only the parts that changed since this phone's copy. Everything again at least once a day, to be safe. */
async function changedRows(tbl,have,at){have=have||{};at=at||{};
  const heads=(await rest(tbl+"?select=key,updated_at"))||[],full=!D.fullAt||Date.now()-D.fullAt>864e5;
  const want=heads.filter(h=>full||!(h.key in have)||at[h.key]!==h.updated_at).map(h=>h.key);
  const got=want.length?(await rest(tbl+"?select=key,value,updated_at"+(want.length<heads.length?"&key=in.("+want.map(k=>encodeURIComponent('"'+k+'"')).join(",")+")":"")))||[]:[];
  const rows={},stamps={};for(const h of heads){if(h.key in have){rows[h.key]=have[h.key];stamps[h.key]=h.updated_at}}
  for(const g of got){rows[g.key]=g.value;stamps[g.key]=g.updated_at}
  return {rows,at:stamps,full,fetched:got.length}}
async function load(){
  if(loading||(session&&session.must_change))return;loading=true;loadError="";render();
  try{
    await flush();
    const [jobs,prog,meta,...prep]=await Promise.all([restAll("jobs?select="+LIST_COLS+"&order=score.desc,found_at.desc"),
      restAll("study_progress?select=item,status,note,done_at"),changedRows("meta",D.meta,D.metaAt),
      ...PREP_T.map(t=>restAll(t+"?select=id,aim,track,data,updated_at,deleted"))]);
    /* who this is: the owner (admin) or a member they added; a member's phone works things out itself from the shared
       content (there's no PC behind it). No members table yet (older setup SQL): the owner. */
    let role="admin",shared=null;
    try{const mr=await rest("members?select=role");role=((mr||[])[0]||{}).role||"admin";
      if(role==="member")shared=await changedRows("shared",D.shared,D.sharedAt)}
    catch(e){if(e instanceof AuthError)throw e;role=D.role||"admin";shared=D.shared?{rows:D.shared,at:D.sharedAt}:null}
    D={jobs,prog:Object.fromEntries(prog.map(p=>[p.item,p])),meta:meta.rows,metaAt:meta.at,loadedAt:new Date().toISOString(),
       prep:Object.fromEntries(PREP_T.map((t,i)=>[t,Object.fromEntries(prep[i].map(r=>[r.id,r]))])),role,shared:shared&&shared.rows,sharedAt:shared&&shared.at,
       fullAt:meta.full?Date.now():D.fullAt};
    await unseal(D);LS.set("data",D);keepData();if(!D.locked)flush().catch(()=>{});
  }catch(e){if(e instanceof AuthError){signOutLocal();return}loadError=navigator.onLine?e.message:"Offline: showing what was last loaded."}
  finally{loading=false;render();if(D.loadedAt&&!isMember())rfLoad().catch(()=>{})}}
/* encryption (phone/crypt.js): open what the PC sealed; seal what this phone sends. Without the passphrase, sealed
   rows stay out of view and edits to them wait in the queue (never sent readable). */
const encKey=()=>Crypt.on((D.meta||{}).crypto)?(D.locked?null:LS.get("enckey",null)):"";
async function unseal(d){const pub=(d.meta||{}).crypto;d.locked=false;if(!Crypt.on(pub)){LS.del("enckey");return d}
  let k=LS.get("enckey",null);if(k&&!(await Crypt.check(k,pub))){k=null;LS.del("enckey")}
  const op=async v=>{try{return await Crypt.open(k,v)}catch(e){d.locked=true;return undefined}};
  for(const j of d.jobs||[])for(const f of Crypt.JOB_FIELDS)if(Crypt.isSealed(j[f])){const v=await op(j[f]);j[f]=v===undefined?(f==="notes"?"":[]):v}
  for(const t of Crypt.ENC_TABLES){const m=(d.prep||{})[t]||{};for(const [id,r] of Object.entries(m))if(Crypt.isSealed(r.data)){const v=await op(r.data);if(v===undefined)delete m[id];else r.data=v}}
  const pm=(d.meta||{}).prep;if(pm&&Crypt.isSealed(pm.offers)){const v=await op(pm.offers);pm.offers=v===undefined?null:v}
  if(!k)d.locked=true;return d}
async function sealFor(c){const k=encKey(),need=(c.kind==="prep"&&Crypt.ENC_TABLES.includes(c.table))||(c.kind==="job"&&Crypt.JOB_FIELDS.includes(c.field));
  if(!need||k==="")return c;if(!k)return null;     // locked: only what must be sealed waits
  return c.kind==="prep"?{...c,row:{...c.row,data:await Crypt.seal(k,c.row.data)}}:{...c,value:await Crypt.seal(k,c.value,c.field==="notes")}}
function lockHtml(){if(!D.locked)return"";
  return `<div class="card" id="lockCard" style="margin-bottom:12px"><h3>Your data is encrypted</h3><p class="meta" style="font-size:13px;margin:4px 0 8px">Type the passphrase you set on your PC (Settings → Cloud and phone) to see your interview logs, stories and projects here. It stays on this phone. Edits you make wait until then.</p>
    <input class="in" id="lockP" type="password" autocomplete="current-password" aria-label="Encryption passphrase" placeholder="Passphrase"><button class="btn block primary" id="lockGo" style="margin-top:8px">Unlock</button></div>`}
let flushing=null;   // one send at a time: coming back online can fire several triggers at once
function flush(){if(flushing)return flushing;
  flushing=(async()=>{while(queue.length&&navigator.onLine){const c=queue[0],x=await sealFor(c);if(!x)break;   // locked: wait for the passphrase
      /* applied only if newer than that field's last edit (an older offline edit never overwrites a newer one) */
      let ok=false;
      try{ok=x.kind==="prep"?await rest("rpc/prep_put",{method:"POST",body:{p_table:x.table,p_rows:[x.row]}})
            :x.kind==="job"?await rest("rpc/edit_job",{method:"POST",body:{p_id:Number(x.target),p_field:x.field,p_value:x.value,p_at:x.at}})
                           :await rest("rpc/edit_study",{method:"POST",body:{p_item:x.target,p_field:x.field,p_value:x.value,p_at:x.at}})}
      catch(e){if(e instanceof AuthError||!/HTTP 4\d\d/.test(e.message))throw e   /* refused (e.g. a bad value): dropped, not retried forever, and said */
        const why=(e.message.match(/"message"\s*:\s*"([^"]{1,120})/)||[])[1]||e.message.replace(/^Supabase: /,"").slice(0,120);
        toast("Couldn't save a change: "+why)}
      if(ok)keep(c);queue=queue.slice(1);LS.set("queue",queue);LS.set("data",D)}})()
    .finally(()=>{flushing=null});
  return flushing}
/* the job list as it stands with your edits on top */
function edits(){return queue}
function keep(c){/* a sent edit becomes part of the loaded copy */
  if(c.kind==="prep"){D.prep=D.prep||{};(D.prep[c.table]=D.prep[c.table]||{})[c.row.id]=c.row;return}
  if(c.kind==="job"){const j=D.jobs.find(x=>String(x.id)===c.target);if(j)j[c.field]=c.value}
  else{const p=D.prog[c.target]=D.prog[c.target]||{item:c.target,status:"not started",note:""};p[c.field]=c.value}}
function jobsView(){const by=new Map(D.jobs.map(j=>[String(j.id),{...j}]));
  for(const c of edits())if(c.kind==="job"&&by.has(c.target))by.get(c.target)[c.field]=c.value;return [...by.values()]}
function progView(){const p={};for(const [k,v] of Object.entries(D.prog||{}))p[k]={...v};
  for(const c of edits())if(c.kind==="study"){p[c.target]=p[c.target]||{status:"not started",note:""};p[c.target][c.field]=c.value}return p}
function edit(kind,target,field,value){queue.push({kind,target:String(target),field,value,at:new Date().toISOString()});LS.set("queue",queue);
  render();flush().catch(()=>{})}
const isDone=(p,id)=>["done","needs revision"].includes((p[id]||{}).status);

/* ---------- small helpers ---------- */
const reasonsOf=j=>Array.isArray(j.reasons)?j.reasons:[];
const ivsOf=j=>Array.isArray(j.interviews)?j.interviews:[];
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const ago=iso=>{if(!iso)return"";const s=(Date.now()-new Date(iso))/1000;return s<90?"just now":s<3600?Math.round(s/60)+" min ago":s<86400?Math.round(s/3600)+" h ago":Math.round(s/86400)+" d ago"};
const fmtDate=s=>s?new Date(s.length===10?s+"T00:00":s).toLocaleDateString(undefined,{day:"numeric",month:"short"}):"";
const scoreMax=()=>((D.meta||{}).info||{}).score_max||23;
const band=s=>s>=scoreMax()*.6?"hi":s>=scoreMax()*.4?"mid":"";
const modeText=j=>j.work_mode==="remote"?"Remote":j.work_mode==="hybrid"?"Hybrid"+(j.office_days!=null?` · ${j.office_days} d`:""):j.work_mode==="onsite"?"On-site":"";
const simKey=j=>String(j.company||"").toLowerCase().replace(/[^a-z0-9]/g,"")+"|"+String(j.title||"").toLowerCase().replace(/\(.*?\)|\[.*?\]|\b(req|job)?\s*#?\d{4,}\b/g," ").replace(/[^a-z0-9+#]+/g," ").trim();
let toastTimer=null;
function toast(msg,action,fn){let t=$("toast");if(!t){t=document.createElement("div");t.id="toast";t.className="toast";t.setAttribute("role","status");document.body.appendChild(t)}
  t.innerHTML=`<span>${esc(msg)}</span>${action?`<button id="toastAct">${esc(action)}</button>`:""}`;t.classList.remove("hide");
  if(action)$("toastAct").onclick=()=>{t.classList.add("hide");fn()};clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.add("hide"),action?6000:2600)}
