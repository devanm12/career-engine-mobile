/* Eonova phone app: the game screens. Loaded in order by index.html; the files share one global scope. */
"use strict";
/* ---------- the game (docs/GAME_PLAN.md; rules in game.js, the same file the PC uses) ---------- */
function gameRow(){return ((prepRows("prep_goals").find(x=>x.id==="settings:game")||{}).data)||{}}
function gameOn(){Game.setLook(gameRow().look);return gameRow().on!==false}
function gameState(P){P=P||prepData();if(!P)return null;const a=P.aims.find(x=>x.id==="software")||P.aims[0]||{};
  const g=Game.compute({sessions:prepRows("prep_sessions").map(r=>({...r.data,id:r.id,aim:r.aim,track:r.track})).filter(s=>!s.open),tasks:P.tasks,
    attempts:prepRows("prep_attempts").map(r=>({...r.data,id:r.id,track:r.track})),reviews:prepRows("prep_reviews").map(r=>({...r.data,id:r.id,track:r.track})),
    evidence:(D.meta.prep||{}).evidence||[],path:(D.meta.prep||{}).path,bosses:(D.meta.prep||{}).bosses,firsts:(D.meta.prep||{}).firsts,groups:a.groups,weekly:a.weekly,days:P.days,rows:prepRows("prep_xp")});
  if(g.claimsNeeded.length){for(const id of g.claimsNeeded)putRow("prep_xp",id,null,null,{at:new Date().toISOString()});LS.set("queue",queue);flush().catch(()=>{})}
  if(g.expNeeded.length){for(const r of g.expNeeded)putRow("prep_xp",r.id,null,null,r.data);LS.set("queue",queue);flush().catch(()=>{});
    const last=g.expNeeded[g.expNeeded.length-1].data,pl=Game.PLACES.find(p=>p.id===last.place);tripsP.fresh=last;
    setTimeout(()=>toast(`Your hero is back from ${pl.title}: +${last.coins} coins${last.find?", and a rare find!":""}`),0)}
  return g}
function heroCardP(){if(!gameOn())return "";const g=gameState();if(!g)return "";const p=Math.round(100*(g.xp-g.levelXp)/Math.max(1,g.nextXp-g.levelXp));
  return `<div class="card herocard" id="tHero" role="button" tabindex="0" aria-label="Open your hero">${Game.heroOf(g,56,{mood:heroMood(g),level:g.level})}<div class="hs">
    <b>${esc(g.age.title)}</b> <span class="meta">· level ${g.level}</span><div class="xpbar"><i style="--p:${p}%"></i></div>
    <div class="meta" style="font-size:12.5px">${g.destination?(openSessionP(prepData())?"🧭 Out at ":"🧭 Next: ")+esc(g.destination.title):"🧭 Pick a trip in Hero"}</div></div>
    <div style="text-align:right"><div class="coin">${COIN()} <span data-count="${g.coins}">${g.coins}</span></div><div class="meta" style="font-size:12.5px">🔥 ${g.streak.daily} · ${g.streak.weekly} wk</div></div></div>${Game.comebackHtml(g)}`}
/* game pictures: an icon in the text colour; a tile (gt) with a state: gold, off, boss; the coin */
/* what the hero is doing right now: training while you study, or out on the expedition you picked */
/* company logos: the 96 px copies your PC sends with the sync (the app itself holds none and asks no one), else a
   tile with the initial in a colour fixed per company (the same as on the PC) */
const coHue=n=>{let h=0;for(const ch of n||"")h=(h*31+ch.charCodeAt(0))>>>0;return h%360};
function clogo(name,size,big){const s=size||18,src=(((D&&D.meta)||{}).logos||{})[name],k=big?"clogo big":"clogo";
  return src&&/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(src)?`<img class="${k}" src="${src}" alt="" width="${s}" height="${s}">`
    :`<span class="${k} tile" aria-hidden="true" style="width:${s}px;height:${s}px;font-size:${Math.round(s*.55)}px;background:hsl(${coHue(name)} 45% 40%)" data-i="${esc(((name||"?").trim()[0]||"?").toUpperCase())}"></span>`}
function heroMood(g){const P=prepData(),o=P&&openSessionP(P);return o?(g.destination?"away":"train"):Game.dayMood(g)}
function GI(k,c){return window.SkillIcons&&SkillIcons.gi?SkillIcons.gi(k,c):""}
function GT(k,c){const s=GI(k);return s?`<span class="gt ${c||""}">${s}</span>`:""}
function COIN(){return GI("ui:coins","coin-i")}
function heroHtml(){if(!gameOn())return `<div class="empty">${GT("tab:overview","lg off")}<b>The game is off</b>Turn it on under More. It kept counting meanwhile.</div>`;
  const g=gameState();if(!g)return `<div class="empty">${GT("tab:overview","lg off")}<b>Nothing yet</b>${isMember()?"Your hero appears once the study plan has loaded: pull down to refresh.":"Your hero arrives with your PC's next sync."}</div>`;
  const hv=[["overview","Hero"],["trips","Trips"],["ladders","Ladders"],["shop","Shop"],["training","Training"]],hmore=isMember()&&!obFold.hero&&!["ladders","training"].includes(heroView);
  const tabs=`<div class="seg hv" role="group" aria-label="Hero" style="margin-bottom:12px">${hv.filter(([k])=>!hmore||!["ladders","training"].includes(k)).map(([k,l])=>`<button data-hv="${k}" class="${heroView===k?"on":""}" aria-pressed="${heroView===k}">${GI("tab:"+k)}${l}</button>`).join("")}${isMember()?`<button data-obfold="hero" aria-expanded="${!hmore}">${hmore?"More ▾":"Less ▴"}</button>`:""}</div><p class="coin" style="margin:-4px 0 10px">${COIN()} ${g.coins} coins</p>`;
  if(heroView!=="overview")return tabs+heroSub(g);
  const p=Math.round(100*(g.xp-g.levelXp)/Math.max(1,g.nextXp-g.levelXp)),mx=Math.max(10,...Object.values(g.stats)),na=g.nextAge;
  return `${obTip("hero")}${tabs}<div class="hero-art">${Game.homeBack(g)}${Game.heroOf(g,150,{mood:heroMood(g),level:g.level})}${Game.moodText(g,heroMood(g))?`<p class="meta hero-mood">${esc(Game.moodText(g,heroMood(g)))}</p>`:""}</div>
  <div class="card"><h3>${esc(g.age.title)} · level ${g.level}</h3><div class="xpbar"><i style="--p:${p}%"></i></div><p class="meta" style="margin:0"><span data-count="${g.nextXp-g.xp}">${g.nextXp-g.xp}</span> XP to level ${g.level+1}</p>
    ${na?`<p class="meta" style="margin:6px 0 0">Next age, <b>${esc(na.title)}</b>: level ${na.level}${na.competent?`, ${na.competent} topics Competent (now ${g.competent})`:""}${na.bosses?`, ${na.bosses} boss${na.bosses>1?"es":""}`:""}.</p>`:""}</div>
  <div class="card" style="display:flex;justify-content:space-between;gap:10px"><div><div class="meta">Coins</div><div class="coin" style="font-size:20px">${COIN()} <span data-count="${g.coins}">${g.coins}</span></div></div>
    <div><div class="meta">Streak</div><div>🔥 ${g.streak.daily} d · ${g.streak.weekly} wk</div><div class="meta" style="font-size:12px">${g.streak.freezes} freeze${g.streak.freezes===1?"":"s"}</div></div>
    <div><div class="meta">Morale</div><div style="font-size:20px">${g.morale}</div></div></div>
  <div class="card"><h3>Stats</h3>${Game.STATS.map(s=>`<div class="stat"><span>${GI("stat:"+s)} ${Game.STAT_TITLE[s]}</span><div class="xpbar"><i style="--p:${Math.round(100*g.stats[s]/mx)}%"></i></div><b style="text-align:right">${g.stats[s]}</b></div>`).join("")}</div>
  ${questsP(g)}
  <div class="card"><h3>Journal</h3>${g.log.length?g.log.slice(0,15).map(l=>`<div class="note"><span class="t">${esc(l.what)}</span><span class="meta">+${l.xp}</span>${l.coins?`<span class="coin">${COIN()} ${l.coins}</span>`:""}</div>`).join(""):`<p class="meta" style="margin:0">Finish a session and your hero starts growing.</p>`}</div>${trophiesP(g)}`}


let heroView=LS.get("heroview","overview");
const LVLP={"not started":"Not started",learning:"Learning",practicing:"Practicing",competent:"Competent",strong:"Strong"};
function pathP(g){const P=(D.meta.prep||{}).path;if(!P)return "";const ev=new Map(((D.meta.prep||{}).evidence||[]).map(e=>[e.key,e])),gp=new Map((g.path||[]).map(l=>[l.id,l]));
  return `<div class="card" id="pathCard"><h3>Your study path</h3><p class="meta" style="margin:0 0 8px;font-size:13px">+${Math.round((Game.PATH_BONUS-1)*100)}% XP and coins for work on the current stage or an earlier one. Jumping ahead still counts, without the bonus. Reviews are always fine.</p>
  ${P.lanes.map(l=>{const cur=(gp.get(l.id)||l).current,s=l.stages[cur];return `<p style="margin:10px 0 4px"><b>${esc(l.title)}</b> <span class="meta">· stage ${Math.min(cur+1,l.stages.length)} of ${l.stages.length}${s?": "+esc(s.title):""}</span></p>
    ${s?`<p class="meta" style="margin:0 0 6px;font-size:13px">${esc(s.why)}</p><div class="tags">${s.topics.map(k=>{const e=ev.get(k)||{title:k,level:"not started"};return `<span class="tag ${["practicing","competent","strong"].includes(e.level)?"ok":""}">${esc(e.title)} · ${LVLP[e.level]}</span>`}).join("")}</div>`:`<p class="meta">Every stage cleared.</p>`}`}).join("")}</div>`}
function expLogP(e,anim){const pl=Game.PLACES.find(p=>p.id===e.place)||{title:e.place};
  return `<div class="card"><h3>${e.free?"Scout":"Expedition"}: ${esc(pl.title)}</h3><p class="meta" style="margin:0 0 4px;font-size:12.5px">${e.ok?"Success":"Retreated"} · ${e.chance}% chance</p>
  <ul class="explog ${anim?"anim":""}">${(e.events||[]).map((x,i)=>`<li style="animation-delay:${i*.45}s">${esc(x)}</li>`).join("")}</ul></div>`}
function questsP(g){const left=2-g.questSwaps;
  return `<div class="card" id="questCard"><h3>This week's quests</h3>${g.quests.map(q=>`<div class="row2">${GT("ui:quest","sm"+(q.done?" gold":""))}<div class="grow"><div>${esc(q.title)}</div><div class="meta" style="font-size:12.5px">${q.have}/${q.need} · ${COIN()} ${q.coins}</div></div>
    ${q.done?`<span class="tag ok">Done</span>`:q.accepted?`<span class="tag">Accepted</span>`:`<button class="btn sm primary" data-qacc="${q.id}">Accept</button>${left>0?`<button class="btn sm" data-qswap="${q.id}">Swap</button>`:""}`}</div>`).join("")}</div>`}
function questSaveP(g,acc,swap){const cur=(prepRows("prep_xp").find(r=>r.id==="quests:"+g.questWeek)||{}).data||{};
  const d={accepted:[...new Set([...(cur.accepted||[]),...(acc?[acc]:[])])],swapped:[...new Set([...(cur.swapped||[]),...(swap?[swap]:[])])],at:new Date().toISOString()};
  prepAct(()=>putRow("prep_xp","quests:"+g.questWeek,null,null,d),acc?"Quest accepted.":"Swapped.")}
function trophiesP(g){if(isMember())g={...g,achievements:g.achievements.filter(a=>!/^first_(applied|interview)$/.test(a.id))};return `<div class="card"><h3>Trophies</h3>${Game.trophyShelf(g)}<p class="meta" style="margin:0 0 6px;font-size:13px">Bosses ${g.bossList.filter(b=>b.passed).length} of ${g.bossList.length} · achievements ${g.achievements.filter(a=>a.at).length} of ${g.achievements.length}</p>
  <div class="tags">${g.bossList.filter(b=>b.passed).map(b=>`<span class="tag warn">${GI("ui:trophy")} ${esc(b.title)}</span>`).join("")}${g.achievements.map(a=>`<span class="tag ${a.at?"ok":""}" title="${esc(a.how)}">${a.at?GI("ui:medal")+" ":""}${esc(a.title)}</span>`).join("")}</div></div>`}
function bossFormP(b){return `<div class="card" id="bossForm"><h3>${esc(b.title)}</h3><p style="margin:0 0 6px">${esc(b.task)}</p><p class="meta" style="font-size:13px;margin:0 0 8px">${b.minutes} min limit · AI help up to level ${b.max_ai}. Do it, then log it honestly.</p>
  ${b.criteria.map((c,i)=>`<label class="row2" style="gap:10px"><input type="checkbox" class="check" data-crit="${i}"><span class="grow">${esc(c)}</span></label>`).join("")}
  <div class="row2" style="gap:10px"><label class="grow">Minutes<input type="number" id="bMin" class="in" min="1"></label><label class="grow">AI help<select id="bAi" class="in">${["0 none","1 explain","2 some code","3 most"].map((x,i)=>`<option value="${i}">${x}</option>`).join("")}</select></label></div>
  <label>Notes<textarea id="bNotes" class="in" rows="2"></textarea></label><button class="btn block primary" id="bLog" data-bossid="${b.id}" style="margin-top:8px">Log the result</button></div>`}
function bossLogP(g,b){const crit=[...document.querySelectorAll("#bossForm [data-crit]:checked")].map(x=>+x.dataset.crit),min=+$("bMin").value,ai=+$("bAi").value,notes=$("bNotes").value;
  const r=Game.bossCheck(b,crit,min,ai),at=new Date().toISOString();if(min<=0)return toast("Say how long it took.");
  /* the same as prep/plan.py boss_log */
  prepAct(()=>{putRow("prep_attempts",rid("a"),"software",b.track,{title:"Boss: "+b.challenge,ref:"boss:"+b.id,topic:b.topic,kind:b.kind,result:r.passed?"alone":"hints",ai_level:ai,minutes:min,errors:[],
      what_wrong:"",learned:notes,session:null,source:{type:"boss",ref:b.id},at});
    if(r.passed)putRow("prep_xp","claim:boss:"+b.id,null,null,{at,minutes:min,ai_level:ai,notes});
    else putReview({id:rid("r"),aim:"software",track:b.track,kind:"mistake",title:"Boss: "+b.challenge,ref:"boss:"+b.id,topic:b.topic,step:0,due:today(),notes,status:"active",
      prompt:"Retry it without looking at your notes or the solution.",history:[],created_at:at})},
    r.passed?"Boss defeated!":"Not this time: "+r.why.join(", ")+". Logged as a retry.");
  tripsP.fight=r.passed?b.id:null;bossOpen=null}
let bossOpen=null;
function tripsP(g){const fresh=tripsP.fresh;tripsP.fresh=null;
  return `<p class="meta" style="margin:0 0 10px;font-size:13px">Your hero sets out each time you study (10+ min) and comes back when you finish. Coins and rare finds, never XP. Nothing is ever lost.</p>
  <button class="btn block ${g.scoutedToday?"":"primary"}" id="scoutBtn" ${g.scoutedToday||!g.destination?"disabled":""}>${g.scoutedToday?"Scouted today":g.destination?"Scout "+esc(g.destination.title)+" (free, once a day)":"Pick a destination first"}</button>
  ${heroMood(g)==="away"&&!fresh?`<div style="margin-top:12px">${Game.expeditionLive(g,g.destination)}</div>`:""}${fresh?`<div style="margin-top:12px">${Game.expeditionReplay(g,fresh)}${expLogP(fresh,true)}</div>`:""}
  ${Game.REGIONS.filter((r,ri)=>ri<=g.ageIndex+1).map((r,ri)=>`<div class="card" style="margin-top:12px"><h3 class="gh">${GT("region:"+r.id,"sm")}${esc(r.title)}</h3>${Game.regionBanner(r.id,r.title,ri>g.ageIndex)}${Game.PLACES.filter(p=>p.ri===ri).map(p=>{const cg=Game.canGo(g,p),dest=g.destination&&g.destination.id===p.id;
    return `<div class="row2">${GT("place:"+p.id,dest?"gold":cg.ok?"":"off")}<div class="grow"><div>${esc(p.title)}</div><div class="meta" style="font-size:12.5px">${Game.STAT_TITLE[p.stat]} · ${cg.ok?`chance ${Math.round(Game.chance(g,p)*100)}%`:esc(cg.why)}</div></div>
      ${dest?`<span class="tag ok">Destination</span>`:cg.ok?`<button class="btn sm" data-dest="${p.id}">Go</button>`:""}</div>`}).join("")}
    ${(()=>{const b=g.bossList.find(x=>x.region===r.id);if(!b)return "";return `<div class="row2"><span style="line-height:0;${ri<=g.ageIndex?"":"filter:grayscale(1);opacity:.6"}">${Game.bossSvg(r.id,44,b.title)}</span><div class="grow"><div>${esc(b.title)}</div><div class="meta" style="font-size:12.5px">Boss · ${esc(b.challenge)} (real)${ri>g.ageIndex?" · opens in the "+esc(Game.AGES[ri].title)+" age":""}</div></div>
      ${b.passed?`<button class="btn sm" data-fight="${b.id}">Replay</button>`:ri<=g.ageIndex?`<button class="btn sm primary" data-boss="${b.id}">Take on</button>`:""}</div>
      ${bossOpen===b.id?bossFormP(b):""}${tripsP.fight===b.id?`${Game.fightScene(g,b)}<ul class="explog anim">${Game.bossFight(g,b).map((x,i)=>`<li style="animation-delay:${i}s">${esc(x)}</li>`).join("")}</ul>`:""}`})()}</div>`).join("")}
  ${g.exps.slice(0,5).map(e=>expLogP(e,false)).join("")}`}
function heroSub(g){
  if(heroView==="trips")return tripsP(g);
  if(heroView==="ladders")return Object.entries(Game.LADDERS).map(([k,l])=>{const cur=g.ladder[k],next=l.steps[cur+1],nx=next&&{ladder:k,step:cur+1,...next},cb=nx&&Game.canBuy(g,nx);
    return `<div class="card"><h3 class="gh">${GT(l.steps[cur].id,"gold")}${esc(l.title)}</h3><div style="display:flex;align-items:center;gap:10px;margin:0 0 4px">${Game.ladderPic(k,cur,l.steps[cur].title)}<p style="margin:0">Now: <b>${esc(l.steps[cur].title)}</b>${k==="rank"?` · wage ×${l.steps[cur].wage}`:""}</p></div><p class="meta" style="margin:0 0 8px;font-size:13px">${esc(l.perk)}</p>
      ${next?`<button class="btn block ${cb.ok?"primary":""}" data-buy="${esc(next.id)}" ${cb.ok?"":"disabled"}>${GI(next.id)} ${esc(next.title)} · ${COIN()} ${next.price}</button>${cb.ok?"":`<p class="meta" style="margin:6px 0 0;font-size:13px">${esc(cb.why)}</p>`}`:`<p class="meta" style="margin:0">The top of this ladder.</p>`}</div>`}).join("");
  if(heroView==="shop")return `<p class="meta" style="margin:0 0 10px">Gear helps on expeditions only. Coins come from your work.</p>`+Game.AGES.map((a,i)=>`<div class="card"><h3>${esc(a.title)} set</h3>${Game.GEAR.filter(x=>x.age===i&&(!x.find||g.owned.has(x.id))).map(it=>{
      const own=g.owned.has(it.id),worn=g.equip[it.slot]===it.id,cb=Game.canBuy(g,it);
      return `<div class="row2">${GT(it.id,own?"gold":i>g.ageIndex?"off":"")}<div class="grow"><div>${esc(it.title)}</div><div class="meta" style="font-size:12.5px">${esc(it.slotTitle)} · ${Object.entries(it.bonus).filter(([,n])=>n).map(([s,n])=>`+${n} ${Game.STAT_TITLE[s]}`).join(", ")}${!own&&!cb.ok?" · "+esc(cb.why):""}</div></div>
        ${own?(worn?`<span class="tag ok">Wearing</span>`:`<button class="btn sm" data-wear="${esc(it.id)}">Wear</button>`):`<button class="btn sm" data-buy="${esc(it.id)}" ${cb.ok?"":"disabled"}>${COIN()} ${it.price}</button>`}</div>`}).join("")}</div>`).join("");
  if(heroView==="training")return pathP(g)+`<div class="card"><h3>Skill tree</h3><p class="meta" style="margin:0 0 10px">Your real topics as a game skill tree. A topic lights up with what you've shown (never with ticks): bronze, silver, then gold. A pulsing ring means ready to take; a lock means what it builds on isn't at Practicing yet (never enforced). Drag to move, pinch to zoom, tap a topic.</p><div id="stMount"></div></div>`;
  return ""}
function mountTreeP(){const el=document.getElementById("stMount");if(!el)return;const M=D.meta.prep||{},evl=M.evidence||[],P=prepData();
  SkillTree.mount(el,{id:"phone",topics:evl,after:M.tree||{},ev:Object.fromEntries(evl.map(x=>[x.key,x])),tracks:P?P.aims[0].tracks:[],labels:LVLP,track:LS.get("treetrack",""),hero:M.hero,names:LS.get("treenames","hero"),mode:LS.get("treemode",innerWidth<560?"list":"map")},
    {onTrack:k=>LS.set("treetrack",k),onNames:v=>LS.set("treenames",v),onMode:v=>LS.set("treemode",v),onTrain:stTrainP})}
function stTrainP(k){const M=D.meta.prep||{},P=prepData(),pv=progView(),have=new Set(P.tasks.filter(x=>!["done","rejected"].includes(x.status)).map(x=>x.item).filter(Boolean));
  const c=((M.train||{})[k]||[]).find(x=>!isDone(pv,x.item)&&!have.has(x.item));
  if(!c)return toast(isMember()?"Nothing new to train here right now, or everything in it is done.":"Nothing new to train here until your PC syncs again, or everything in it is done.");
  const b={};for(const f of ["title","track","topic","item","kind","minutes","difficulty","links"])if(c[f]!=null)b[f]=c[f];
  prepAct(()=>addTask({...b,aim:"software",status:"ready",source:{type:"train",ref:k}}),"Added to your backlog, ready: "+c.title)}
function bindHero(){mountTreeP();const m=$("main");m.onclick=e=>{if(e.target.closest("#stMount"))return;const v=e.target.closest("[data-hv]");if(v){heroView=v.dataset.hv;LS.set("heroview",heroView);render();return}
  const b=e.target.closest("button");if(!b)return;const g=gameState();
  if(b.dataset.buy){const it=Game.ladderItems().concat(Game.GEAR).find(x=>x.id===b.dataset.buy),cb=Game.canBuy(g,it);if(!cb.ok)return toast(cb.why);
    const r=Game.buyRow(it);Game.celebrate("buy");if(it.slot)Game.flagEquip();prepAct(()=>putRow("prep_xp",r.id,null,null,r.data),"Bought: "+it.title+".")}
  else if(b.dataset.qacc)questSaveP(g,b.dataset.qacc,null);
  else if(b.dataset.qswap)questSaveP(g,null,b.dataset.qswap);
  else if(b.dataset.boss){bossOpen=bossOpen===b.dataset.boss?null:b.dataset.boss;tripsP.fight=null;render()}
  else if(b.dataset.fight){tripsP.fight=b.dataset.fight;render()}
  else if(b.id==="bLog")bossLogP(g,g.bossList.find(x=>x.id===b.dataset.bossid));
  else if(b.dataset.dest){const pl=Game.PLACES.find(p=>p.id===b.dataset.dest);prepAct(()=>putRow("prep_xp","equip:expedition",null,null,{item:pl.id,at:new Date().toISOString()}),"Destination: "+pl.title+".")}
  else if(b.id==="scoutBtn"){const id=Game.scoutId(),res=Object.assign(Game.resolve(g,g.destination.id,id,0,true),{at:new Date().toISOString()});tripsP.fresh=res;prepAct(()=>putRow("prep_xp",id,null,null,res),"Scouting "+g.destination.title+".")}
  else if(b.dataset.wear){const it=Game.GEAR.find(x=>x.id===b.dataset.wear);Game.flagEquip();prepAct(()=>putRow("prep_xp","equip:"+it.slot,null,null,{item:it.id,at:new Date().toISOString()}),"Wearing: "+it.title+".")}}}
