/* Study resources as preview cards, the same on the PC and the phone (option A):
   - a YouTube video or playlist: its thumbnail, title and channel; selecting it plays it right there, in YouTube's
     privacy-enhanced player (youtube-nocookie.com), loaded only when you press play;
   - any other page: the site's icon and name, what it is (Docs, Article, Code…) and that it opens in the browser.
   Previews come from the PC (prep/previews.py): the PC page shows its stored images, the phone gets small copies
   with the sync, so neither asks YouTube or the site anything before you press play or open the link.
   A playing video survives the page redrawing itself (Res.hold before, Res.restore after) where the browser can
   move an iframe without reloading it (Element.moveBefore); elsewhere it starts again. */
(function(root){
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const R={data:{videos:{},sites:{}},playing:null,held:null,onChange:null};

  function yt(url){let u;try{u=new URL(url)}catch(e){return null}
    const h=u.hostname.toLowerCase(),q=u.searchParams;let vid=null,list=q.get("list");
    if(h==="youtu.be"||h==="www.youtu.be")vid=u.pathname.slice(1).split("/")[0];
    else if(/^(www\.|m\.)?youtube(-nocookie)?\.com$/.test(h)){if(u.pathname==="/watch")vid=q.get("v");
      else{const m=u.pathname.match(/^\/(embed|shorts|live)\/([^/]+)/);if(m)vid=m[2]}}
    else return null;
    if(vid&&(!/^[\w-]{6,20}$/.test(vid)||vid==="videoseries"))vid=null;if(list&&!/^[\w-]{10,64}$/.test(list))list=null;
    if(u.pathname==="/playlist"&&list)return {kind:"playlist",vid:null,list};
    return vid?{kind:"video",vid,list}:list?{kind:"playlist",vid:null,list}:null}
  const host=url=>{try{return new URL(url).hostname.toLowerCase()}catch(e){return ""}};
  const bare=h=>h.replace(/^www\./,"");
  function embed(y){return y.kind==="playlist"?`https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(y.list)}&autoplay=1&rel=0`
    :`https://www.youtube-nocookie.com/embed/${encodeURIComponent(y.vid)}?autoplay=1&rel=0${y.list?"&list="+encodeURIComponent(y.list):""}`}
  /* the link's own name, tidied: "SOLID (Wikipedia)" -> "SOLID" when the bracket names the site */
  function tidy(name,siteName,h){const m=String(name||"").match(/^(.*\S)\s*\(([^)]*)\)\s*$/);
    if(m){const b=m[2].toLowerCase();if(b&&(siteName.toLowerCase().includes(b)||b.includes(siteName.toLowerCase())||bare(h).includes(b.replace(/\s+/g,""))))return m[1]}
    return name||bare(h)}
  /* the link's name as a fallback title for a video: "Low Level Design (playlist) · Gaurav Sen" */
  function vidName(name){const [t,by]=String(name||"").split(" · ");return {title:t.replace(/\s*\((playlist|video|course|series)\)\s*$/i,"").trim()||"YouTube video",by:(by||"").trim()}}

  function card(name,url){const y=yt(url);return y?videoCard(name,url,y):pageCard(name,url)}
  function videoCard(name,url,y){
    if(R.playing===url)return player(name,url,y);
    const p=R.data.videos[url]||{},f=vidName(name),title=p.title||f.title,by=p.by||f.by,kind=(p.kind||y.kind)==="playlist"?"Playlist":"Video";
    if(p.ok===false)return `<a class="res vid gone" href="${esc(url)}" target="_blank" rel="noopener"><span class="res-th none" aria-hidden="true"><span class="n">${kind}</span></span>
      <span class="res-tx"><span class="t">${esc(title)}</span>${by?`<span class="s">${esc(by)}</span>`:""}<span class="k">${p.why==="gone"?"No longer on YouTube":"Can't play here"} · open on YouTube ↗</span></span></a>`;
    return `<button type="button" class="res vid" data-play="${esc(url)}" aria-label="Play ${kind.toLowerCase()} here: ${esc(title)}${by?" by "+esc(by):""}">
      <span class="res-th${p.src?"":" none"}" aria-hidden="true">${p.src?`<img src="${esc(p.src)}" alt="" loading="lazy" decoding="async">`:""}<span class="pl"><i></i></span><span class="n">▶ ${kind}</span></span>
      <span class="res-tx"><span class="t">${esc(title)}</span>${by?`<span class="s">${esc(by)}</span>`:""}<span class="k">YouTube ${kind.toLowerCase()} · plays here</span></span></button>`}
  function pageCard(name,url){const h=host(url),s=R.data.sites[h]||{},site=s.n||bare(h),kind=s.k||"Page",title=tidy(name,site,h);
    return `<a class="res art" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${esc(title)}, ${esc(kind)} on ${esc(site)}, opens in the browser">
      <span class="res-ic" aria-hidden="true">${s.src?`<img src="${esc(s.src)}" alt="" loading="lazy" decoding="async">`:esc((site[0]||"?").toUpperCase())}</span>
      <span class="res-tx"><span class="t">${esc(title)}</span><span class="s">${esc(site)}</span><span class="k">${esc(kind)} · opens in browser ↗</span></span></a>`}
  function player(name,url,y){const p=R.data.videos[url]||{},title=p.title||vidName(name).title,keep=R.held&&R.held.dataset.u===url;
    return `<div class="res-player" data-u="${esc(url)}"><div class="vidbox">${keep?"":`<iframe class="res-if" data-u="${esc(url)}" src="${esc(embed(y))}" title="${esc(title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`}</div>
      <div class="cap"><span>Playing: ${esc(title)}</span><a href="${esc(url)}" target="_blank" rel="noopener">YouTube ↗</a><button type="button" data-stop aria-label="Close the video">✕</button></div></div>`}

  /* keep a playing video across a redraw: move its iframe aside, then into the new player */
  function hold(){R.held=null;const f=document.querySelector("iframe.res-if");if(!f||!document.body.moveBefore||f.dataset.u!==R.playing)return;
    let h=document.getElementById("resHold");if(!h){h=document.createElement("div");h.id="resHold";h.hidden=true;document.body.appendChild(h)}
    try{h.moveBefore(f,null);R.held=f}catch(e){R.held=null}}
  function restore(){const f=R.held;R.held=null;if(!f)return;
    const box=[...document.querySelectorAll(".res-player .vidbox")].find(b=>b.parentNode.dataset.u===f.dataset.u&&!b.querySelector("iframe"));
    if(box){try{box.moveBefore(f,null);return}catch(e){}}f.remove()}
  function redraw(fn){hold();try{return fn()}finally{restore()}}

  /* set by each app: the previews (with image src already worked out) and how to redraw */
  function set(data){R.data={videos:(data&&data.videos)||{},sites:(data&&data.sites)||{}}}
  document.addEventListener("click",e=>{const p=e.target.closest&&e.target.closest("[data-play]"),s=e.target.closest&&e.target.closest("[data-stop]");
    if(p){e.preventDefault();R.playing=p.dataset.play;R.onChange&&R.onChange();const pl=document.querySelector(`.res-player[data-u="${CSS.escape(R.playing)}"]`);
      if(pl){pl.scrollIntoView({block:"nearest",behavior:"smooth"});const b=pl.querySelector("[data-stop]");b&&b.focus({preventScroll:true})}}
    else if(s){e.preventDefault();const u=R.playing;R.playing=null;R.onChange&&R.onChange();
      const c=u&&document.querySelector(`[data-play="${CSS.escape(u)}"]`);c&&c.focus({preventScroll:true})}});
  root.Res=Object.assign(R,{yt,card,embed,tidy,set,hold,restore,redraw})
})(typeof window!=="undefined"?window:globalThis);
