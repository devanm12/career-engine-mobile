/* The game's pictures (docs/GAME_PLAN.md 9a: SVG drawn in code, no generated images). Loaded after game.js by both the PC
   dashboard (/gameart.js) and the phone, so the hero looks the same everywhere.

   Game.heroSvg(ageId, size, opts): the hero in one fixed pose. The age sets the base colours and extras (the arcane
   sparks, the star glow); each gear slot (head, body, weapon, off-hand, cloak) is its own layer, drawn from what's
   worn (opts.equip = {slot: gear id}, as Game.compute gives it), so any mix of gear lines up. opts.companion (0-4)
   adds the companion beside the hero. Nothing worn in a slot: a cloth hood, a plain tunic, a walking stick, empty
   hand, no cloak. Every drawing is a few hundred bytes, uses no images and works offline. */
(function (root) {
  "use strict";
  const Game = root.Game;

  /* base colours per age: [clothes, accent, trim] */
  const COLORS = { wanderer: ["#b49a76", "#8c7355", "#6b5a44"], squire: ["#9a6b43", "#7a7f88", "#5b4030"],
    knight: ["#9aa7b6", "#c9ced6", "#6a5038"], arcane: ["#5c6fb3", "#a99be8", "#2e2a55"], star: ["#2b3242", "#5ee7ff", "#c0c8d8"] };

  /* The idle animation: CSS loops on the drawing's parts (breathing, blinking, the weapon swaying, the cloak, the
     companion), and moves when you tap the hero on the Hero page. The style travels inside the SVG, so the PC and the
     phone both get it; it all stops when the device asks for reduced motion. */
  const HERO_CSS = `.hr{overflow:visible}.hr *{transform-box:view-box}
.hr .hr-up{animation:hr-breath 3.6s ease-in-out infinite;transform-origin:60px 112px}
.hr .hr-head{animation:hr-tilt 7.2s ease-in-out infinite;transform-origin:60px 74px}
.hr .hr-eyes{animation:hr-blink 5.2s infinite;transform-box:fill-box;transform-origin:center}
.hr .hr-staff{animation:hr-sway 4.8s ease-in-out infinite;transform-origin:24px 128px}
.hr .hr-cloak{animation:hr-cape 4.2s ease-in-out infinite;transform-origin:60px 74px}
.hr .hr-shadow{animation:hr-shade 3.6s ease-in-out infinite;transform-origin:60px 132px}
.hr .hr-glow{animation:hr-glow 4s ease-in-out infinite}
.hr .hr-spark{animation:hr-spark 3.2s ease-in infinite;opacity:0}
.hr .hr-shine{animation:hr-visor 2.6s ease-in-out infinite}
.hr .hr-flame{animation:hr-flame .35s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:top}
.hr .hr-pet{animation:hr-bob 2.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.hr .hr-tail{animation:hr-wag .7s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:left bottom}
.hr .hr-wing{animation:hr-flap .45s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:right bottom}
.hr .hr-wing2{animation:hr-flap .45s ease-in-out infinite alternate-reverse;transform-box:fill-box;transform-origin:left bottom}
.hr.hr-hop .hr-all{animation:hr-hop .55s cubic-bezier(.3,.7,.4,1);transform-origin:60px 130px}
.hr.hr-hop .hr-shadow{animation:hr-shadhop .55s cubic-bezier(.3,.7,.4,1)}
@keyframes hr-breath{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(-1.4px) scale(1.012,1.018)}}
@keyframes hr-tilt{0%,100%{transform:rotate(0)}30%{transform:rotate(-1.6deg)}70%{transform:rotate(1.2deg)}}
@keyframes hr-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
@keyframes hr-sway{0%,100%{transform:rotate(-1.5deg)}50%{transform:rotate(2deg)}}
@keyframes hr-cape{0%,100%{transform:skewX(0)}50%{transform:skewX(-3deg)}}
@keyframes hr-shade{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.95)}}
@keyframes hr-glow{0%,100%{opacity:.08}50%{opacity:.2}}
@keyframes hr-spark{0%{opacity:0;transform:translateY(0)}20%{opacity:.9}100%{opacity:0;transform:translateY(-26px)}}
@keyframes hr-bob{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-4px) rotate(3deg)}}
@keyframes hr-visor{0%,100%{opacity:.35}50%{opacity:.85}}
@keyframes hr-flame{from{transform:scaleY(.7);opacity:.75}to{transform:scaleY(1.15);opacity:1}}
@keyframes hr-wag{from{transform:rotate(-18deg)}to{transform:rotate(22deg)}}
@keyframes hr-flap{from{transform:rotate(-22deg)}to{transform:rotate(18deg)}}
@keyframes hr-hop{0%{transform:scale(1.06,.92)}35%{transform:translateY(-8px) scale(.97,1.03)}70%{transform:translateY(0) scale(1.05,.94)}100%{transform:none}}
@keyframes hr-shadhop{0%{transform:scaleX(1.05)}35%{transform:scaleX(.7);opacity:.05}70%{transform:scaleX(1.06)}100%{transform:none}}
.hr .hr-sweat,.hr .hr-road,.hr .hr-burst,.hr .hr-lvltxt,.hr .hr-cup,.hr .hr-zz{opacity:0}
.hr.hr-cheer .hr-all,.hr.hr-trophy .hr-all{animation:hr-cheer 1.8s ease-in-out infinite;transform-origin:60px 130px}
.hr.hr-cheer .hr-rarm,.hr.hr-trophy .hr-rarm{transform:rotate(-120deg);transform-origin:89px 86px}
.hr.hr-trophy .hr-cup{opacity:1}.hr.hr-trophy .hr-off{opacity:0}
.hr.hr-tired .hr-head{animation:none;transform:translateY(3px) rotate(6deg);transform-origin:60px 74px}
.hr.hr-tired .hr-eyes{animation:none;transform:scaleY(.3)}.hr.hr-tired .hr-up{animation-duration:6s}
.hr.hr-tired .hr-zz{animation:hr-zz 3s ease-in infinite}.hr.hr-tired .hr-zz2{animation-delay:1.5s}
.hr.hr-equip .hr-all{animation:hr-hop .55s cubic-bezier(.3,.7,.4,1);transform-origin:60px 130px}
.hr.hr-equip .hr-burst{animation:hr-burst 1.2s ease-out;transform-origin:60px 62px}
@keyframes hr-cheer{0%,55%,100%{transform:none}18%{transform:translateY(-9px)}36%{transform:none}45%{transform:translateY(-4px)}}
@keyframes hr-zz{0%{opacity:0;transform:translate(0,0)}20%{opacity:.9}100%{opacity:0;transform:translate(8px,-18px)}}
.hr.hr-look .hr-lookg{animation:hr-look 2.4s ease-in-out}
.hr.hr-wave .hr-rarm{animation:hr-wave 1.8s ease-in-out;transform-origin:89px 86px}
.hr.hr-stretch .hr-up{animation:hr-stretch 1.7s ease-in-out;transform-origin:60px 112px}
.hr.hr-stretch .hr-rarm{animation:hr-reach 1.7s ease-in-out;transform-origin:89px 86px}
.hr.hr-train .hr-staff{animation:hr-strike 1.2s cubic-bezier(.5,0,.3,1) infinite;transform-origin:31px 86px}
.hr.hr-train .hr-up{animation:hr-breath 1.2s ease-in-out infinite}
.hr.hr-train .hr-sweat{animation:hr-sweat 2.4s ease-in infinite}
.hr.hr-away .hr-legl{animation:hr-step .8s ease-in-out infinite;transform-origin:46px 106px}
.hr.hr-away .hr-legr{animation:hr-step .8s ease-in-out infinite reverse;transform-origin:73px 106px}
.hr.hr-away .hr-all{animation:hr-march .4s ease-in-out infinite alternate}
.hr.hr-away .hr-staff{animation:hr-sway 1.6s ease-in-out infinite;transform-origin:24px 128px}
.hr.hr-away .hr-road{opacity:.5;animation:hr-road .8s linear infinite}
.hr.hr-lvl .hr-all{animation:hr-jump 1.1s cubic-bezier(.3,.7,.4,1);transform-origin:60px 130px}
.hr.hr-lvl .hr-burst{animation:hr-burst 1.8s ease-out;transform-origin:60px 62px}
.hr.hr-lvl .hr-lvltxt{animation:hr-lvltxt 2.6s ease-out}
@keyframes hr-look{0%,100%{transform:translateX(0)}18%,40%{transform:translateX(-4px)}58%,82%{transform:translateX(4px)}}
@keyframes hr-wave{0%,100%{transform:rotate(0)}18%{transform:rotate(-146deg)}34%{transform:rotate(-120deg)}50%{transform:rotate(-148deg)}66%{transform:rotate(-120deg)}82%{transform:rotate(-142deg)}}
@keyframes hr-stretch{0%,100%{transform:none}40%,60%{transform:translateY(-3px) scale(1.03,1.07)}}
@keyframes hr-reach{0%,100%{transform:none}40%,60%{transform:rotate(-160deg)}}
@keyframes hr-strike{0%,100%{transform:rotate(0)}35%{transform:rotate(-20deg)}48%{transform:rotate(16deg)}62%{transform:rotate(10deg)}}
@keyframes hr-sweat{0%{opacity:0;transform:translateY(0)}15%{opacity:.85}70%{opacity:.85}100%{opacity:0;transform:translateY(10px)}}
@keyframes hr-step{0%,100%{transform:rotate(14deg)}50%{transform:rotate(-14deg)}}
@keyframes hr-march{from{transform:translateY(0)}to{transform:translateY(-2.5px)}}
@keyframes hr-road{from{stroke-dashoffset:0}to{stroke-dashoffset:24}}
@keyframes hr-jump{0%{transform:scale(1.04,.95)}30%{transform:translateY(-22px) scale(.98,1.03)}55%{transform:translateY(-22px) rotate(-4deg)}80%{transform:translateY(0) scale(1.03,.96)}100%{transform:none}}
@keyframes hr-burst{0%{opacity:0;transform:scale(.4) rotate(0)}25%{opacity:.95}100%{opacity:0;transform:scale(1.25) rotate(25deg)}}
@keyframes hr-lvltxt{0%{opacity:0;transform:translateY(8px)}20%,75%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-6px)}}
@media (prefers-reduced-motion:reduce){.hr *,.hr.hr-hop .hr-all,.hr.hr-hop .hr-shadow{animation:none!important}.hr .hr-spark{opacity:0}.hr.hr-away .hr-road{opacity:0}}`;

  const HELM = "M26 46 Q26 10 60 10 Q94 10 94 46 L94 62 Q94 74 82 74 L38 74 Q26 74 26 62 Z";
  const TORSO = "M34 74 Q60 64 86 74 L90 110 Q60 118 30 110 Z";

  /* ---- the gear, one drawing per item. Each returns {color} for the body, or SVG text for the other slots ---- */
  const HEAD = {
    none: c => `<path d="${HELM}" fill="${c[0]}"/><path d="M34 22 Q60 6 86 22" fill="none" stroke="${c[2]}" stroke-width="2" opacity=".45"/>`,
    wanderer_head: c => `<path d="${HELM}" fill="${c[0]}"/><ellipse cx="60" cy="21" rx="42" ry="7.5" fill="#d9b25f"/>` +
      `<path d="M38 21 Q39 3 60 3 Q81 3 82 21 Z" fill="#e6c579"/><rect x="38.5" y="15" width="43" height="4" fill="#a8452f"/>` +
      `<path d="M24 22 l-5 3 M96 22 l5 3 M44 26 l-2 4 M78 26 l2 4" stroke="#c99f4c" stroke-width="1.4"/>`,
    squire_head: () => `<path d="${HELM}" fill="#8d96a3"/><rect x="25" y="29" width="70" height="7" rx="3" fill="#6f7884"/>` +
      `<circle cx="34" cy="32.5" r="1.6" fill="#c9ced6"/><circle cx="60" cy="32.5" r="1.6" fill="#c9ced6"/><circle cx="86" cy="32.5" r="1.6" fill="#c9ced6"/>` +
      `<path d="M60 12 L60 29" stroke="#a7afba" stroke-width="3"/>`,
    knight_head: () => `<path d="M58 12 Q50 -6 84 -2 Q70 4 70 14 Z" fill="#b8322f"/><path d="${HELM}" fill="#c9ced6"/>` +
      `<path d="M30 40 Q60 30 90 40" fill="none" stroke="#a3abb7" stroke-width="2"/><rect x="34" y="31" width="52" height="7" rx="2" fill="#8d96a3"/>` +
      `<path d="M40 34.5 H80" stroke="#2a2a2a" stroke-width="1.6"/>`,
    arcane_head: () => `<path d="M30 24 Q16 10 20 0 Q28 12 38 16 Z M90 24 Q104 10 100 0 Q92 12 82 16 Z" fill="#2e2a55"/>` +
      `<path d="${HELM}" fill="#7d6fd0"/><circle class="hr-shine" cx="60" cy="22" r="5" fill="#e2d8ff"/>` +
      `<path d="M60 17 v10 M55 22 h10" stroke="#5c4fb0" stroke-width="1.4"/><path d="M30 34 H90" stroke="#a99be8" stroke-width="2"/>`,
    star_head: () => `<line x1="78" y1="14" x2="86" y2="-2" stroke="#c0c8d8" stroke-width="1.6"/><circle class="hr-shine" cx="86" cy="-3" r="2.4" fill="#5ee7ff"/>` +
      `<path d="${HELM}" fill="#c0c8d8"/><path d="M30 30 H90" stroke="#8a93a6" stroke-width="2"/>`,
    find_isles: c => `<path d="${HELM}" fill="${c[0]}"/><path d="M34 22 L34 6 L44 14 L52 2 L60 12 L68 2 L76 14 L86 6 L86 22 Z" fill="#e8c95a" stroke="#b8952e" stroke-width="1"/>` +
      `<circle cx="60" cy="16" r="3" fill="#2fb8b0"/><circle cx="44" cy="18" r="2" fill="#5ad1e6"/><circle cx="76" cy="18" r="2" fill="#5ad1e6"/>` };
  /* the face: a visor for the star visor, skin for everything else */
  const darkFace = id => id === "star_head";

  const BODY = {   // [main colour, details]
    none: c => [c[0], `<rect x="34" y="96" width="52" height="6" rx="3" fill="${c[2]}" opacity=".8"/>`],
    wanderer_body: () => ["#b49a76", `<rect x="42" y="80" width="9" height="8" fill="#9a8160"/><path d="M42 80 h9 v8 h-9 z" fill="none" stroke="#6b5a44" stroke-width=".8" stroke-dasharray="2 1.5"/>` +
      `<path d="M34 97 Q60 103 86 97" stroke="#c8a96a" stroke-width="4" fill="none"/><path d="M60 99 l-3 9 M61 99 l3 8" stroke="#c8a96a" stroke-width="2.4"/>`],
    squire_body: () => ["#9a6b43", `<path d="M60 72 V94" stroke="#5b4030" stroke-width="1.4"/><path d="M56 76 L64 80 L56 84 L64 88 L56 92" fill="none" stroke="#e0c49a" stroke-width="1.4"/>` +
      `<rect x="33" y="95" width="54" height="7" rx="3" fill="#5b4030"/><rect x="56" y="94.5" width="8" height="8" rx="1.5" fill="none" stroke="#d9b25f" stroke-width="1.6"/>`],
    knight_body: () => ["#9aa7b6", `<path d="M38 78 Q60 70 82 78 L80 92 Q60 98 40 92 Z" fill="#c3cbd5"/><path d="M36 100 Q60 106 84 100 M37 106 Q60 112 83 106" stroke="#7b8796" stroke-width="1.6" fill="none"/>` +
      `<circle cx="31" cy="82" r="10" fill="#c9ced6"/><circle cx="89" cy="82" r="10" fill="#c9ced6"/><path d="M50 82 Q60 78 70 82" stroke="#fff" stroke-width="1.6" opacity=".6" fill="none"/>`],
    arcane_body: () => ["#5c6fb3", `<path d="M44 72 Q60 80 76 72" fill="none" stroke="#2e2a55" stroke-width="4"/><path d="M60 80 l-6 8 l6 8 l6 -8 z" fill="none" stroke="#d7ccff" stroke-width="1.6" class="hr-shine"/>` +
      `<path d="M40 100 h6 m4 0 h6 m8 0 h6 m4 0 h6" stroke="#d7ccff" stroke-width="1.4" class="hr-shine"/><rect x="34" y="104" width="52" height="5" rx="2.5" fill="#2e2a55"/>`],
    star_body: () => ["#2b3242", `<path d="M40 78 H80 M38 92 H82 M60 70 V114" stroke="#46506a" stroke-width="1.4"/><circle cx="60" cy="86" r="6" fill="#141c2a"/>` +
      `<circle class="hr-shine" cx="60" cy="86" r="4" fill="#5ee7ff"/><rect x="34" y="100" width="52" height="5" rx="2.5" fill="#c0c8d8"/>`],
    find_highlands: () => ["#4f7d5a", Array.from({ length: 4 }, (_, r) => Array.from({ length: 5 }, (_, i) =>
      `<path d="M${40 + i * 9 + (r % 2) * 4.5} ${80 + r * 7} q4.5 5 9 0" fill="none" stroke="#8fc49a" stroke-width="1.2"/>`).join("")).join("") +
      `<rect x="34" y="106" width="52" height="5" rx="2.5" fill="#2f4a36"/>`] };

  /* weapons are held in the left hand (25, 97); the group swings with the training strikes */
  const WEAPON = {
    none: () => `<line x1="22" y1="34" x2="26" y2="130" stroke="#7a5a3a" stroke-width="4" stroke-linecap="round"/><circle cx="22" cy="33" r="3.6" fill="#8c6a45"/>`,
    wanderer_weapon: () => `<line x1="22.5" y1="34" x2="26" y2="130" stroke="#9b7b52" stroke-width="3.2" stroke-linecap="round"/><path d="M20.7 35 L22 22 L24.4 34.8 Z" fill="#d9c49a"/>` +
      `<path d="M23.5 70 l4 -3" stroke="#9b7b52" stroke-width="2" stroke-linecap="round"/>`,
    squire_weapon: () => `<path d="M22 46 L27.5 46 L27 91 L22.5 91 Z" fill="#cfd5dd"/><path d="M22 46 L24.8 38 L27.5 46 Z" fill="#cfd5dd"/>` +
      `<line x1="24.8" y1="44" x2="24.8" y2="90" stroke="#9aa3af" stroke-width="1"/><rect x="15" y="90" width="20" height="4" rx="2" fill="#8a6a3a"/>` +
      `<rect x="23" y="94" width="4" height="10" fill="#5b4030"/><circle cx="25" cy="106" r="2.6" fill="#d9b25f"/>`,
    knight_weapon: () => `<line x1="22" y1="30" x2="26" y2="130" stroke="#6a5038" stroke-width="4" stroke-linecap="round"/><path d="M17 30.2 L21.3 10 L27 29.8 Z" fill="#c9ced6"/>` +
      `<path d="M22 32 L8 37 L22 42 Z" fill="#b8322f"/>`,
    arcane_weapon: () => `<line x1="22" y1="30" x2="26" y2="130" stroke="#2e2a55" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M21 30 Q6 22 12 6 Q16 20 30 22 Z" fill="#c9bfff"/><circle class="hr-shine" cx="22" cy="28" r="4.5" fill="#a99be8"/>`,
    star_weapon: () => `<line x1="22.5" y1="56" x2="26" y2="130" stroke="#c0c8d8" stroke-width="4" stroke-linecap="round"/>` +
      `<line x1="20.5" y1="6" x2="22.5" y2="56" stroke="#5ee7ff" stroke-width="6" stroke-linecap="round" opacity=".35" class="hr-shine"/>` +
      `<line x1="20.5" y1="6" x2="22.5" y2="56" stroke="#e8fdff" stroke-width="2.4" stroke-linecap="round"/><rect x="18" y="54" width="10" height="6" rx="2" fill="#46506a"/>`,
    find_ring: () => `<path d="M20 24 L29 24 L28 89 L21 89 Z" fill="#fff4c9"/><path d="M20 24 L24.5 8 L29 24 Z" fill="#fff4c9"/>` +
      `<path d="M20 24 L24.5 8 L29 24 L28 89 L21 89 Z" fill="none" stroke="#ffd34d" stroke-width="1.2" class="hr-shine"/>` +
      `<path d="M12 89 Q24.5 84 37 89 L37 93 Q24.5 89 12 93 Z" fill="#7d6fd0"/><rect x="23" y="93" width="4" height="11" fill="#2e2a55"/><circle cx="25" cy="106" r="3" fill="#5ee7ff"/>` };

  /* the off-hand sits in the right hand (93.5, 103) and moves with the wave */
  const OFFHAND = {
    none: () => "",
    wanderer_offhand: () => `<ellipse cx="98" cy="100" rx="10" ry="10" fill="#9aa0a8"/><ellipse cx="98" cy="100" rx="7" ry="7" fill="none" stroke="#7b8189" stroke-width="1.2"/><circle cx="98" cy="100" r="2.4" fill="#5d636b"/>`,
    squire_offhand: () => `<circle cx="98" cy="100" r="11" fill="#8a5a33"/><path d="M90 94 H106 M88.5 100 H107.5 M90 106 H106" stroke="#6b4426" stroke-width="1.2"/>` +
      `<circle cx="98" cy="100" r="11" fill="none" stroke="#5b4030" stroke-width="2"/><circle cx="98" cy="100" r="3.4" fill="#b9c0c9"/>`,
    knight_offhand: () => `<path d="M87 86 H111 Q111 108 99 118 Q87 108 87 86 Z" fill="#dfe3e9" stroke="#8d96a3" stroke-width="1.6"/>` +
      `<path d="M99 89 V112 M90 97 H108" stroke="#b8322f" stroke-width="4"/>`,
    arcane_offhand: () => `<g transform="rotate(-10 99 100)"><rect x="89" y="88" width="20" height="25" rx="2" fill="#3b2f7a"/><rect x="91" y="88" width="17" height="25" rx="1.5" fill="#4b3f9a"/>` +
      `<circle class="hr-shine" cx="99.5" cy="100.5" r="5" fill="none" stroke="#e2d8ff" stroke-width="1.4"/><path d="M99.5 96 v9 M95 100.5 h9" stroke="#e2d8ff" stroke-width="1"/></g>`,
    star_offhand: () => `<path d="M99 84 L112 91.5 L112 106.5 L99 114 L86 106.5 L86 91.5 Z" fill="#5ee7ff" opacity=".22"/>` +
      `<path class="hr-shine" d="M99 84 L112 91.5 L112 106.5 L99 114 L86 106.5 L86 91.5 Z" fill="none" stroke="#5ee7ff" stroke-width="1.8"/>`,
    find_outskirts: () => `<path d="M90 92 Q90 110 98 110 Q106 110 106 92" fill="none" stroke="#c0c8d8" stroke-width="5" stroke-linecap="round"/>` +
      `<circle cx="91.5" cy="98" r=".9" fill="#5d636b"/><circle cx="104.5" cy="98" r=".9" fill="#5d636b"/><circle cx="93" cy="105" r=".9" fill="#5d636b"/><circle cx="103" cy="105" r=".9" fill="#5d636b"/>` };

  /* cloaks hang behind the body; the jet pack sits on the back */
  const CAPE = "M32 76 Q60 68 88 76 L98 124 Q60 132 22 124 Z";
  const CLOAK = {
    none: () => "",
    wanderer_cloak: () => `<path d="M32 76 Q60 68 88 76 L97 120 L90 125 L84 121 L76 127 L66 122 L58 128 L48 122 L40 127 L32 121 L23 124 Z" fill="#8a7a63"/>` +
      `<rect x="88" y="104" width="6" height="7" fill="#a39274" transform="rotate(8 91 107)"/>`,
    squire_cloak: () => `<path d="${CAPE}" fill="#5d7a4a"/><path d="M28 118 Q60 126 92 118" stroke="#4a6239" stroke-width="2" fill="none"/>`,
    knight_cloak: () => `<path d="${CAPE}" fill="#a33a3a"/><path d="M30 120 Q60 128 90 120" stroke="#d9b25f" stroke-width="2" fill="none"/>`,
    arcane_cloak: () => `<path d="${CAPE}" fill="#3b2f7a"/><path class="hr-shine" d="M32 76 L22 124 Q60 132 98 124 L88 76" fill="none" stroke="#b9a6ff" stroke-width="2.4"/>`,
    star_cloak: () => `<rect x="22" y="70" width="13" height="28" rx="5" fill="#46506a"/><rect x="85" y="70" width="13" height="28" rx="5" fill="#46506a"/>` +
      `<path class="hr-flame" d="M23.5 98 Q28.5 116 33.5 98 Z" fill="#ffb347"/><path class="hr-flame" d="M86.5 98 Q91.5 116 96.5 98 Z" fill="#ffb347"/>` +
      `<path class="hr-flame" d="M26 98 Q28.5 108 31 98 Z" fill="#fff1a8"/><path class="hr-flame" d="M89 98 Q91.5 108 94 98 Z" fill="#fff1a8"/>`,
    find_marches: () => `<path d="${CAPE}" fill="#dfe7ee"/>` + Array.from({ length: 6 }, (_, i) =>
      `<path d="M${30 + i * 12} ${96 + (i % 2) * 6} q4 14 2 26" stroke="#9fb3c4" stroke-width="1.4" fill="none"/>`).join("") };

  /* companions beside the hero (outside the hop, with their own small life) */
  const PET = [
    () => "",
    () => `<g class="hr-pet" style="animation-duration:3.4s"><path class="hr-tail" d="M114 118 q6 -8 4 -14" stroke="#8a6440" stroke-width="3" fill="none" stroke-linecap="round"/>` +
      `<ellipse cx="108" cy="124" rx="9" ry="7" fill="#a0794f"/><rect x="101" y="126" width="3.4" height="8" rx="1.5" fill="#8a6440"/><rect x="108" y="126" width="3.4" height="8" rx="1.5" fill="#8a6440"/>` +
      `<circle cx="100" cy="114" r="6.5" fill="#a0794f"/><path d="M95 110 q-3 6 1 9" fill="#6b4a2c"/><ellipse cx="95" cy="116" rx="2.6" ry="2" fill="#6b4a2c"/>` +
      `<circle cx="99" cy="113" r="1.1" fill="#2a2a2a"/></g>`,
    () => `<g class="hr-pet" style="animation-duration:2.2s"><path class="hr-wing" d="M104 44 Q92 30 96 26 Q104 34 108 42 Z" fill="#7a5a3a"/>` +
      `<ellipse cx="108" cy="46" rx="6" ry="4.6" fill="#8c6a45"/><circle cx="113" cy="42" r="3.4" fill="#e9dcc6"/><path d="M116 42 l3 1.5 l-3 1" fill="#d9a400"/>` +
      `<path class="hr-wing2" d="M110 44 Q122 30 118 26 Q112 34 108 42 Z" fill="#6b4a2c"/><circle cx="114" cy="41.4" r=".9" fill="#2a2a2a"/></g>`,
    () => `<g class="hr-pet" style="animation-duration:3s"><path d="M10 52 Q4 40 12 30 Q14 40 22 42 Q22 54 10 52 Z" fill="#9fe8ff" opacity=".85"/>` +
      `<circle cx="14" cy="44" r="7" fill="#c8f4ff"/><circle cx="12" cy="43" r="1.2" fill="#2e2a55"/><circle cx="16.5" cy="43" r="1.2" fill="#2e2a55"/>` +
      `<circle class="hr-shine" cx="14" cy="44" r="10" fill="#9fe8ff" opacity=".25"/></g>`,
    () => `<g class="hr-pet" style="animation-duration:2.6s"><rect x="97" y="16" width="14" height="7" rx="3.5" fill="#c0c8d8"/>` +
      `<circle class="hr-shine" cx="104" cy="19.5" r="2" fill="#5ee7ff"/><line x1="99" y1="16" x2="97" y2="13" stroke="#c0c8d8" stroke-width="1.2"/>` +
      `<line x1="109" y1="16" x2="111" y2="13" stroke="#c0c8d8" stroke-width="1.2"/><path d="M95 12 h6 M107 12 h6" stroke="#8a93a6" stroke-width="1.4"/></g>`];

  const pick = (table, id) => table[id] || table.none;

  /* the hero's look: "f" (the default) or "m", a synced setting (prep_goals settings:game, "look"), so a person's
     PC and phone match. Hers: hair framing the face under any helmet, a ponytail out the back, lashes. Gear, poses and
     moves are shared. */
  const HAIR = "#6b3f2a", HAIR2 = "#8a5536";
  let LOOK = "f";
  const setLook = v => { LOOK = v === "m" ? "m" : "f"; };
  const hairBack = () => `<path d="M86 22 Q108 18 112 40 Q114 58 104 70 Q106 52 98 40 Q94 32 86 30 Z" fill="${HAIR}"/><path d="M92 26 Q106 26 108 42" fill="none" stroke="${HAIR2}" stroke-width="1.4"/>` +
      `<rect x="85" y="22" width="6" height="9" rx="2" fill="#b8322f" transform="rotate(-20 88 26)"/>`;
  const hairFront = dark => dark ? "" :
      `<path d="M36 40 Q36 38 40 38 L44 38 Q40 50 41 66 L36 66 Z" fill="${HAIR}"/><path d="M84 40 Q84 38 80 38 L76 38 Q80 50 79 66 L84 66 Z" fill="${HAIR}"/>` +
      `<path d="M40 38 Q52 46 62 38 Z" fill="${HAIR}"/>`;
  const lashes = `<path d="M48.4 47.8 l-2.8 -0.6 M48.9 46.3 l-2.4 -1.6 M71.6 47.8 l2.8 -0.6 M71.1 46.3 l2.4 -1.6" stroke="#2a2a2a" stroke-width="1.1" stroke-linecap="round"/>`;

  /* ---------- sound (off by default; a setting per device). CC0 effects from Kenney and StarNinjas, see sfx/README.txt ---------- */
  const SFX_NAMES = ["slash", "hit", "hurt", "slam", "magic", "zap", "coins", "buy", "equip", "win", "retreat", "step", "crit"];
  const SOUND_KEY = "eonova.sound";
  const sound = {
    names: SFX_NAMES,
    on() { try { return localStorage.getItem(SOUND_KEY) === "on"; } catch (e) { return false; } },
    set(v) { try { localStorage.setItem(SOUND_KEY, v ? "on" : "off"); } catch (e) { /* no storage */ } },
    play(name, vol) {
      if (!SFX_NAMES.includes(name) || !sound.on() || typeof Audio === "undefined") return;
      try { const a = new Audio((root.EONOVA_SFX || "sfx/") + name + ".mp3"); a.volume = vol == null ? .5 : vol; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); }
      catch (e) { /* no audio here */ }
    } };
  const calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // a piece of gear just bought or put on: the hero hops in a flash for the next few seconds' drawings
  let equipAt = 0;
  const flagEquip = () => { equipAt = Date.now(); sound.play("equip"); };

  const LVL_KEY = "eonova.hero.level";
  function heroSvg(ageId, size, opts) {
    opts = opts || {};
    let react = "";
    if (opts.level) try {
      const last = +(localStorage.getItem(LVL_KEY) || 0);
      if (last && opts.level > last) react = " hr-lvl";
      if (opts.level !== last) localStorage.setItem(LVL_KEY, String(opts.level));
    } catch (e) { /* no storage: no celebration */ }
    if (react) sound.play("win");
    if (Date.now() - equipAt < 4000) react += " hr-equip";
    const mood = ["train", "away", "cheer", "tired", "trophy"].includes(opts.mood) ? " hr-" + opts.mood : "";
    const c = COLORS[ageId] || COLORS.wanderer, s = size || 160, eq = opts.equip || {};
    const glow = ageId === "arcane" || ageId === "star";
    const [bodyColor, bodyBits] = pick(BODY, eq.body)(c);
    const skin = "#f1d9bf", dark = darkFace(eq.head), face = dark ? "#141c2a" : skin, eye = dark ? "#5ee7ff" : "#2a2a2a";
    const blink = `animation-delay:-${(Math.random() * 5).toFixed(2)}s`;
    const sparks = ageId !== "arcane" ? "" : [[24, 30, 0], [14, 52, 1.1], [34, 44, 2.2]].map(([x, y, d]) =>
      `<circle class="hr-spark" cx="${x}" cy="${y}" r="1.8" fill="${c[1]}" style="animation-delay:${d}s"/>`).join("");
    const rays = Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, co = Math.cos(a), si = Math.sin(a);
      return `<line x1="${(60 + co * 50).toFixed(1)}" y1="${(62 + si * 50).toFixed(1)}" x2="${(60 + co * 64).toFixed(1)}" y2="${(62 + si * 64).toFixed(1)}"/>`; }).join("");
    const pet = PET[Math.max(0, Math.min(PET.length - 1, +opts.companion || 0))]();
    const she = (opts.look || LOOK) !== "m";
    const worn = ["head", "body", "weapon", "offhand", "cloak"].map(k => eq[k]).filter(Boolean).join(" ");
    return `<svg class="hr${mood}${react}" viewBox="0 0 120 140" width="${s}" height="${Math.round(s * 140 / 120)}" role="img" aria-label="Your hero"${worn ? ` data-gear="${worn}"` : ""}><style>${HERO_CSS}</style>
      ${glow ? `<circle class="hr-glow" cx="60" cy="70" r="56" fill="${c[1]}" opacity=".12"/>` : ""}
      <g class="hr-burst" stroke="#d9a400" stroke-width="3" stroke-linecap="round">${rays}</g>
      <line class="hr-road" x1="12" y1="137" x2="108" y2="137" stroke="${c[2]}" stroke-width="2" stroke-linecap="round" stroke-dasharray="10 14"/>
      <ellipse class="hr-shadow" cx="60" cy="132" rx="34" ry="5" fill="#000" opacity=".12"/>
      <g class="hr-all">
      <g class="hr-cloak">${pick(CLOAK, eq.cloak)(c)}</g>
      <g class="hr-staff">${pick(WEAPON, eq.weapon)(c)}
      <line x1="31" y1="86" x2="25.5" y2="96" stroke="${bodyColor}" stroke-width="7" stroke-linecap="round"/>
      <circle cx="25" cy="97" r="4.6" fill="${skin}"/></g>
      <g class="hr-legl"><rect x="40" y="104" width="13" height="24" rx="5" fill="${c[2]}"/><rect x="38.5" y="122" width="16" height="7" rx="3.5" fill="#3a2f26"/></g>
      <g class="hr-legr"><rect x="67" y="104" width="13" height="24" rx="5" fill="${c[2]}"/><rect x="65.5" y="122" width="16" height="7" rx="3.5" fill="#3a2f26"/></g>
      <g class="hr-up">
      <path d="${TORSO}" fill="${bodyColor}"/>${bodyBits}
      <g class="hr-rarm"><line x1="89" y1="86" x2="93" y2="101" stroke="${bodyColor}" stroke-width="7" stroke-linecap="round"/><circle cx="93.5" cy="103" r="4.6" fill="${skin}"/><g class="hr-off">${pick(OFFHAND, eq.offhand)(c)}</g>
      <g class="hr-cup" transform="rotate(120 93.5 103)"><path d="M84 84 h19 q0 13 -9.5 14 q-9.5 -1 -9.5 -14z" fill="#e8c95a" stroke="#b8952e"/><path d="M84 87 q-5 0 -4 5 q1 3 5 3 M103 87 q5 0 4 5 q-1 3 -5 3" fill="none" stroke="#b8952e" stroke-width="1.6"/><rect x="92" y="97" width="3.4" height="5" fill="#c9a640"/><rect x="88" y="101" width="11.4" height="3.4" rx="1" fill="#b8952e"/></g></g>
      <circle cx="31" cy="84" r="8" fill="${bodyColor}"/><circle cx="89" cy="84" r="8" fill="${bodyColor}"/>
      <g class="hr-head">${she ? hairBack() : ""}${pick(HEAD, eq.head)(c)}
      <rect x="36" y="38" width="48" height="28" rx="6" fill="${face}"/>${she ? hairFront(dark) : ""}
      ${dark ? "" : `<circle cx="44" cy="58" r="3" fill="#f0a3a3" opacity=".45"/><circle cx="76" cy="58" r="3" fill="#f0a3a3" opacity=".45"/>`}
      <g class="hr-lookg"><g class="hr-eyes" style="${blink}"><ellipse cx="51" cy="51" rx="3" ry="5.4" fill="${eye}"/><ellipse cx="69" cy="51" rx="3" ry="5.4" fill="${eye}"/>${she && !dark ? lashes : ""}</g></g>
      <path class="hr-sweat" d="M97 38 q3 5 0 7 q-3 -2 0 -7z" fill="#7cc4f2"/>
      <text class="hr-zz" x="92" y="26" font-size="11" font-weight="800" fill="#7c8aa5" font-family="system-ui,sans-serif">z</text><text class="hr-zz hr-zz2" x="99" y="16" font-size="8" font-weight="800" fill="#7c8aa5" font-family="system-ui,sans-serif">z</text>
      ${dark ? `<ellipse cx="51" cy="51" rx="6" ry="8" fill="#5ee7ff" opacity=".18"/><ellipse cx="69" cy="51" rx="6" ry="8" fill="#5ee7ff" opacity=".18"/><path class="hr-shine" d="M41 41 L50 41 L42 51 L39 51 Q39 43 41 41 Z" fill="#fff" opacity=".35"/>` : ""}
      </g></g></g>
      ${pet}${sparks}
      <text class="hr-lvltxt" x="60" y="2" text-anchor="middle" font-size="12" font-weight="800" fill="#d9a400" stroke="#fff" stroke-width=".6" paint-order="stroke" font-family="system-ui,sans-serif">LEVEL UP!</text>
    </svg>`;
  }

  /* the big hero on the Hero page: tap it for a move (hop, wave, stretch, look around); left alone, it does one now and
     then by itself. Not while it's busy (training, out on an expedition, celebrating) or when the device asks for less motion. */
  const MOVES = { "hr-hop": 600, "hr-wave": 1850, "hr-stretch": 1750, "hr-look": 2450 };
  // a day mood (cheering, tired, the trophy) steps aside while the move plays, when you tap; the idle moves leave it be
  function heroMove(svg, cls, tapped) {
    const day = svg && (svg.getAttribute("class").match(/\bhr-(cheer|tired|trophy)\b/) || [])[0];
    if (!svg || /hr-(train|away|lvl)\b/.test(svg.getAttribute("class")) || (day && !tapped)) return;
    for (const k in MOVES) svg.classList.remove(k);
    if (day) svg.classList.remove(day);
    void svg.getBoundingClientRect(); svg.classList.add(cls);
    setTimeout(() => { svg.classList.remove(cls); if (day) svg.classList.add(day); }, MOVES[cls]);
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", ev => {
      const svg = ev.target && ev.target.closest && ev.target.closest(".hero-art svg.hr");
      if (!svg) return;
      const k = Object.keys(MOVES); heroMove(svg, Math.random() < .4 ? "hr-hop" : k[1 + Math.floor(Math.random() * 3)], true);
    });
    setInterval(() => {
      for (const svg of document.querySelectorAll("svg.hr.hr-lvl")) svg.classList.remove("hr-lvl");   // the celebration is over
      if (document.hidden || calm()) return;
      for (const svg of document.querySelectorAll(".hero-art svg.hr"))
        if (Math.random() < .45) heroMove(svg, ["hr-look", "hr-look", "hr-wave", "hr-stretch", "hr-hop"][Math.floor(Math.random() * 5)]);
    }, 7000);
  }

  /* ---------- expedition regions: one layered scene each (sky, far land, middle, near), 320 x 110 ---------- */
  const SC_CSS = `.sc .sc-twinkle{animation:sc-tw 2.8s ease-in-out infinite}.sc .sc-glow{animation:sc-tw 3.6s ease-in-out infinite}
.sc .sc-drift{animation:sc-drift 7s ease-in-out infinite alternate}.sc .sc-flow{animation:sc-flow 3s linear infinite}
@keyframes sc-tw{0%,100%{opacity:.35}50%{opacity:1}}
.sc .sc-rain{animation:sc-fall .45s linear infinite}.sc .sc-snow{animation:sc-fall 3.2s linear infinite}
@keyframes sc-fall{from{transform:translateY(-20px)}to{transform:translateY(0)}}
@keyframes sc-drift{from{transform:translateY(0)}to{transform:translateY(-4px)}}@keyframes sc-flow{from{stroke-dashoffset:0}to{stroke-dashoffset:-30}}
@media (prefers-reduced-motion:reduce){.sc *{animation:none!important}}`;
  // a slow turn around (cx, cy) in the drawing's own coordinates (so it also works in the mirrored copy); none with reduced motion
  const calmNow = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const spin = (cx, cy, secs) => calmNow() ? "" : `<animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="${secs}s" repeatCount="indefinite"/>`;
  const tri = (x, y, w, h, f) => `<path d="M${x} ${y} l${w / 2} ${-h} l${w / 2} ${h} Z" fill="${f}"/>`;
  const SCENES = {
    outskirts: () => `<rect width="320" height="110" fill="#cfe8f7"/><g class="sc-sky"><circle cx="270" cy="24" r="12" fill="#ffe08a"/></g>` +
      `<path d="M0 70 Q60 44 130 62 T260 56 T320 60 V110 H0Z" fill="#b5d79c"/><path d="M0 84 Q90 66 180 80 T320 76 V110 H0Z" fill="#8cc070"/>` +
      `<rect x="70" y="44" width="16" height="34" fill="#d9c4a0"/><path d="M66 46 L78 32 L90 46 Z" fill="#a8452f"/>` +
      `<g><path d="M78 46 L78 22 L84 24 Z M78 46 L102 46 L100 52 Z M78 46 L78 70 L72 68 Z M78 46 L54 46 L56 40 Z" fill="#efe6d4" stroke="#8c7355" stroke-width=".8"/>${spin(78, 46, 9)}</g>` +
      `<rect x="150" y="66" width="24" height="16" fill="#efe1c4"/><path d="M146 67 L162 54 L178 67 Z" fill="#8c5a3c"/><rect x="159" y="72" width="6" height="10" fill="#6b4a2c"/>` +
      `<rect x="190" y="70" width="20" height="13" fill="#e8d6b4"/><path d="M187 71 L200 60 L213 71 Z" fill="#9a6b43"/>` +
      `<path d="M0 100 Q120 88 160 96 T320 92" stroke="#d9c49a" stroke-width="8" fill="none"/>` +
      Array.from({ length: 9 }, (_, i) => `<rect x="${222 + i * 10}" y="80" width="2.4" height="10" fill="#8c7355"/>`).join("") + `<path d="M220 83 H312" stroke="#8c7355" stroke-width="1.6"/>`,
    marches: () => `<rect width="320" height="110" fill="#dbe8ef"/><path d="M0 62 Q80 40 160 56 T320 50 V110 H0Z" fill="#9fbf9f"/>` +
      `<path d="M0 78 Q80 70 160 80 T320 74 V96 Q240 90 160 98 T0 94Z" fill="#6fa8c9"/>` +
      `<path class="sc-flow" d="M10 86 H300 M40 92 H280" stroke="#d7ecf7" stroke-width="1.4" stroke-dasharray="12 18"/>` +
      `<path d="M120 80 Q160 52 200 80" fill="none" stroke="#7a5a3a" stroke-width="5"/><path d="M118 80 H202" stroke="#7a5a3a" stroke-width="3"/>` +
      Array.from({ length: 5 }, (_, i) => `<path d="M${132 + i * 14} ${80} V${70 - Math.sin((i + 1) / 6 * Math.PI) * 10}" stroke="#7a5a3a" stroke-width="1.6"/>`).join("") +
      `<rect x="232" y="82" width="26" height="5" rx="1" fill="#9a6b43"/><path d="M245 82 V70 L254 78 Z" fill="#efe6d4"/>` +
      `<path d="M0 110 V98 Q80 94 160 102 T320 98 V110Z" fill="#7fae6a"/>` +
      Array.from({ length: 12 }, (_, i) => `<path d="M${14 + i * 7} 100 q${i % 2 ? 3 : -3} -10 ${i % 2 ? 1 : -1} -16" stroke="#4f7d3a" stroke-width="1.6" fill="none"/>`).join(""),
    highlands: () => `<rect width="320" height="110" fill="#e6eef6"/>` + tri(-20, 84, 150, 66, "#8e9db3") + tri(90, 84, 170, 78, "#7889a2") + tri(210, 84, 140, 60, "#8e9db3") +
      `<path d="M47 22 L35 36 L44 33 L55 38 L60 32 Z M163 8 L150 24 L160 20 L170 26 L178 22 Z M280 26 L270 38 L279 35 L288 39 Z" fill="#fff"/>` +
      `<path d="M0 84 Q160 74 320 84 V110 H0Z" fill="#f4f7fa"/>` +
      `<path d="M226 84 V56 H232 V50 H238 V56 H246 V60 L250 54 L254 60 V84 Z" fill="#5d6778"/><rect x="236" y="68" width="6" height="16" fill="#3e4654"/>` +
      Array.from({ length: 7 }, (_, i) => tri(20 + i * 24 + (i % 2) * 6, 98 - (i % 3) * 3, 16, 26 + (i % 3) * 4, "#2f5a3e")).join("") +
      Array.from({ length: 4 }, (_, i) => tri(268 + i * 12, 100, 12, 20, "#3c6b4b")).join(""),
    isles: () => `<defs><linearGradient id="scIs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d3b4a"/><stop offset="1" stop-color="#2f6a73"/></linearGradient></defs>` +
      `<rect width="320" height="110" fill="url(#scIs)"/><g class="sc-sky"><circle cx="56" cy="24" r="11" fill="#e6f6f2"/><circle class="sc-glow" cx="56" cy="24" r="18" fill="#e6f6f2" opacity=".2"/></g>` +
      `<path d="M0 86 H320 V110 H0Z" fill="#173543"/><path class="sc-flow" d="M8 94 H310 M30 102 H290" stroke="#3f8590" stroke-width="1.2" stroke-dasharray="10 20"/>` +
      `<g class="sc-drift"><path d="M110 58 H170 L156 76 L130 80 Z" fill="#3e5a58"/><path d="M110 58 H170" stroke="#5f9c74" stroke-width="4"/>` +
      `<path d="M124 58 L130 34 L136 58 Z M138 58 L146 26 L154 58 Z" fill="#9fe8ff"/><path class="sc-glow" d="M138 58 L146 26 L154 58 Z" fill="#e6fbff"/></g>` +
      `<g class="sc-drift" style="animation-delay:-3s"><path d="M220 66 H262 L252 80 L232 82 Z" fill="#3e5a58"/><path d="M220 66 H262" stroke="#5f9c74" stroke-width="3"/>` +
      `<path d="M232 66 L238 48 L244 66 Z" fill="#c9a6ff"/><path class="sc-glow" d="M232 66 L238 48 L244 66 Z" fill="#efe6ff"/></g>` +
      `<path d="M270 86 Q290 70 312 86 Z" fill="#2c4b55"/>` +
      [[34, 70], [92, 46], [196, 40], [290, 54]].map(([x, y], i) => `<circle class="sc-twinkle" cx="${x}" cy="${y}" r="2" fill="#bff7c9" style="animation-delay:${i * .7}s"/>`).join(""),
    ring: () => `<rect width="320" height="110" fill="#0f1426"/>` +
      Array.from({ length: 26 }, (_, i) => `<circle class="${i % 3 ? "" : "sc-twinkle"}" cx="${(i * 73) % 320}" cy="${(i * 37) % 60 + 4}" r="${i % 4 ? .8 : 1.3}" fill="#fff" style="animation-delay:${(i % 5) * .5}s"/>`).join("") +
      `<g class="sc-sky"><circle cx="250" cy="30" r="18" fill="#8a6fd0"/><ellipse cx="250" cy="30" rx="34" ry="7" fill="none" stroke="#c9b8ff" stroke-width="2.4" transform="rotate(-14 250 30)"/></g>` +
      [[20, 40, 18], [44, 58, 14], [64, 30, 20], [92, 50, 16], [120, 64, 12], [150, 36, 22], [178, 56, 14], [206, 46, 18], [238, 62, 12], [262, 40, 20], [290, 54, 16]]
        .map(([x, y, w], i) => `<rect x="${x}" y="${y}" width="${w}" height="${100 - y}" fill="${i % 2 ? "#1c2340" : "#232b4d"}"/>` +
          Array.from({ length: Math.floor((96 - y) / 9) }, (_, r) => `<rect class="${(i + r) % 3 ? "" : "sc-twinkle"}" x="${x + 3}" y="${y + 5 + r * 9}" width="${w - 6}" height="2" fill="${i % 3 ? "#5ee7ff" : "#ff5fd2"}" opacity=".7" style="animation-delay:${(i + r) % 4 * .6}s"/>`).join("")).join("") +
      `<rect x="0" y="100" width="320" height="10" fill="#2b3242"/><path d="M0 100 H320" stroke="#5ee7ff" stroke-width="1.2" opacity=".6"/>` };
  /* the sky follows your real clock (dawn, day, dusk, night) and the weather changes now and then (the same all day,
     different between days); purely for looks */
  function skyMood(now) {
    now = now || new Date();
    const h = now.getHours(), day = Math.floor((now.getTime() - now.getTimezoneOffset() * 6e4) / 864e5);
    const time = h >= 20 || h < 5 ? "night" : h < 8 ? "dawn" : h >= 17 ? "dusk" : "day";
    const r = ((day * 2654435761) >>> 0) % 100;
    return { time, weather: r < 16 ? "rain" : r < 24 ? "snow" : "clear" };
  }
  function skyLayer(regionId, sky) {
    if (!sky) return "";
    let w = sky.weather;
    if (w === "rain" && regionId === "highlands") w = "snow";       // it snows in the mountains
    if (w === "snow" && (regionId === "ring" || regionId === "isles")) w = "rain";
    const tint = { night: `<rect width="640" height="110" fill="#0b1030" opacity=".52"/>` + Array.from({ length: 22 }, (_, i) =>
        `<circle class="sc-twinkle" cx="${(i * 97) % 640}" cy="${4 + (i * 37) % 40}" r="${i % 3 ? .9 : 1.4}" fill="#fff" style="animation-delay:${(i % 7) * .4}s"/>`).join(""),
      dusk: `<rect width="640" height="110" fill="#ff7a3d" opacity=".16"/><rect width="640" height="110" fill="#3a1d4a" opacity=".1"/>`,
      dawn: `<rect width="640" height="110" fill="#ffc98a" opacity=".16"/>`, day: "" }[sky.time] || "";
    const fall = w === "rain" ? `<rect width="640" height="110" fill="#3d4a5c" opacity=".16"/><g class="sc-rain" stroke="#a9bfdc" stroke-width="1.2" opacity=".6">` +
        Array.from({ length: 7 }, (_, row) => Array.from({ length: 40 }, (_, i) => `<line x1="${i * 16 + (row % 2) * 8}" y1="${row * 20 - 20}" x2="${i * 16 + (row % 2) * 8 - 3}" y2="${row * 20 - 11}"/>`).join("")).join("") + `</g>`
      : w === "snow" ? `<g class="sc-snow" fill="#fff" opacity=".85">` + Array.from({ length: 7 }, (_, row) => Array.from({ length: 27 }, (_, i) =>
        `<circle cx="${i * 24 + (row % 2) * 12 + (i * 7) % 9}" cy="${row * 20 - 20 + (i * 5) % 9}" r="${i % 2 ? 1.2 : 1.8}"/>`).join("")).join("") + `</g>` : "";
    return `<g class="sc-sky2" data-sky="${sky.time} ${w}">${tint}${fall}</g>`;
  }
  function sceneSvg(regionId, opts) {
    opts = opts || {};
    const draw = SCENES[regionId];
    if (!draw) return "";
    const sky = opts.sky === false || opts.locked ? "" : skyLayer(regionId, opts.sky || skyMood(opts.now));
    // drawn twice (the second mirrored) so wide screens see a whole landscape, not a thin strip of one
    return `<svg class="sc${opts.locked ? " sc-locked" : ""}" viewBox="0 0 640 110" preserveAspectRatio="xMidYMax slice" width="100%" height="${opts.height || 110}" role="img" aria-label="${esc(opts.label || "")}" focusable="false"><style>${SC_CSS}</style>${draw()}<g transform="translate(640 0) scale(-1 1)">${draw().replace(/id="scIs"/, 'id="scIs2"').replace(/url\(#scIs\)/, "url(#scIs2)").replace(/<g class="sc-sky">.*?<\/g>/, "")}</g>${sky}</svg>`;
  }
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

  /* ---------- bosses, one per region (bosses.json 'region'), 120 x 120 ---------- */
  const BOSS_CSS = `.bs .bs-body{transform-box:fill-box;animation:bs-breath 3s ease-in-out infinite;transform-origin:bottom}
.bs .bs-eye{animation:bs-eye 2.4s ease-in-out infinite}.bs .bs-orb{animation:bs-eye 1.8s ease-in-out infinite}
@keyframes bs-breath{0%,100%{transform:scale(1,1)}50%{transform:scale(1.02,1.04)}}@keyframes bs-eye{0%,100%{opacity:.55}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.bs *{animation:none!important}}`;
  const BOSSES = {
    outskirts: () => `<path d="M0 64 Q60 24 120 64 V72 Q60 36 0 72Z" fill="#8c7355"/><g class="bs-body"><ellipse cx="60" cy="96" rx="34" ry="22" fill="#6f9a4f"/>` +
      `<circle cx="60" cy="68" r="17" fill="#7fae5c"/><path d="M50 78 l-2 -6 l4 2 Z M70 78 l2 -6 l-4 2 Z" fill="#f4f0e0"/>` +
      `<circle class="bs-eye" cx="53" cy="66" r="2.6" fill="#ffd34d"/><circle class="bs-eye" cx="67" cy="66" r="2.6" fill="#ffd34d"/>` +
      `<g class="fa-arm" style="transform-box:view-box;transform-origin:92px 108px"><path d="M92 112 L108 70" stroke="#6b4a2c" stroke-width="7" stroke-linecap="round"/><circle cx="108" cy="68" r="7" fill="#7a5a3a"/></g>` +
      `<ellipse cx="34" cy="98" rx="8" ry="10" fill="#7fae5c"/><ellipse cx="88" cy="98" rx="8" ry="10" fill="#7fae5c"/></g>`,
    marches: () => `<path d="M100 20 V112" stroke="#5b4030" stroke-width="3"/><path d="M100 22 H82 L88 30 L82 38 H100 Z" fill="#8a2a2a"/>` +
      `<g class="bs-body"><path d="M32 112 L38 72 Q60 62 82 72 L88 112 Z" fill="#3a3f4a"/><path d="M44 80 H76 M42 92 H78" stroke="#5d6470" stroke-width="2"/>` +
      `<path d="M40 50 Q38 30 60 30 Q82 30 80 50 L80 62 Q60 70 40 62 Z" fill="#2b3038"/><path d="M40 42 Q24 34 26 18 Q34 32 44 36 Z M80 42 Q96 34 94 18 Q86 32 76 36 Z" fill="#d9cfb8"/>` +
      `<path d="M46 52 H74" stroke="#141820" stroke-width="5"/><circle class="bs-eye" cx="53" cy="52" r="2" fill="#ff4a3d"/><circle class="bs-eye" cx="67" cy="52" r="2" fill="#ff4a3d"/>` +
      `<g class="fa-arm" style="transform-box:view-box;transform-origin:26px 96px"><path d="M22 110 L30 58" stroke="#5b4030" stroke-width="4"/><path d="M30 58 Q14 54 16 70 Q24 64 32 66 Z" fill="#b9c0c9"/></g></g>`,
    highlands: () => `<g class="bs-body"><rect x="30" y="58" width="60" height="50" rx="6" fill="#6f7884"/><rect x="44" y="26" width="32" height="32" rx="5" fill="#7d8692"/>` +
      `<rect x="48" y="38" width="24" height="5" rx="2" fill="#2a2e34"/><rect class="bs-eye" x="50" y="39" width="20" height="3" rx="1.5" fill="#ff9a3d"/>` +
      Array.from({ length: 6 }, (_, i) => `<circle cx="${36 + (i % 3) * 24}" cy="${64 + Math.floor(i / 3) * 36}" r="2" fill="#aab2bd"/>`).join("") +
      `<rect x="14" y="60" width="16" height="40" rx="6" fill="#5d6470"/><rect x="90" y="60" width="16" height="40" rx="6" fill="#5d6470"/>` +
      `<rect x="38" y="106" width="16" height="10" rx="3" fill="#4a5058"/><rect x="66" y="106" width="16" height="10" rx="3" fill="#4a5058"/>` +
      `<path d="M98 100 L110 30" stroke="#3e4654" stroke-width="5"/><path d="M104 34 L116 26 L114 44 Z" fill="#aab2bd"/></g>`,
    isles: () => `<circle class="bs-orb" cx="60" cy="64" r="46" fill="#6c3fd0" opacity=".14"/><g class="bs-body"><path d="M30 116 L42 64 Q60 56 78 64 L90 116 Z" fill="#3b2a66"/>` +
      `<path d="M42 64 Q60 76 78 64" fill="none" stroke="#7d5fd0" stroke-width="3"/><circle cx="60" cy="46" r="16" fill="#ece6d4"/>` +
      `<path d="M44 34 L46 22 L52 30 L60 18 L68 30 L74 22 L76 34 Z" fill="#c9a43a"/><circle class="bs-eye" cx="54" cy="46" r="3.4" fill="#7dffb0"/>` +
      `<circle class="bs-eye" cx="66" cy="46" r="3.4" fill="#7dffb0"/><path d="M54 56 H66 M56 54 V58 M60 54 V58 M64 54 V58" stroke="#8c8574" stroke-width="1.2"/>` +
      `<path d="M96 116 L100 30" stroke="#2e2a55" stroke-width="4"/><circle class="bs-orb" cx="100" cy="26" r="7" fill="#7dffb0"/></g>`,
    ring: () => `<circle class="bs-orb" cx="60" cy="60" r="52" fill="#ff3d5a" opacity=".08"/><g class="bs-body">` +
      `<ellipse cx="60" cy="60" rx="54" ry="12" fill="none" stroke="#46506a" stroke-width="3" transform="rotate(-18 60 60)"/>` +
      `<circle cx="60" cy="60" r="30" fill="#141c2a"/><circle cx="60" cy="60" r="30" fill="none" stroke="#2b3242" stroke-width="4"/>` +
      `<circle cx="60" cy="60" r="11" fill="#2b0a12"/><circle class="bs-eye" cx="60" cy="60" r="7" fill="#ff3d5a"/>` +
      `<ellipse cx="60" cy="60" rx="54" ry="12" fill="none" stroke="#8a93a6" stroke-width="2" stroke-dasharray="40 200" transform="rotate(-18 60 60)"/>` +
      `<path d="M38 84 Q30 104 40 116 M82 84 Q92 102 84 116 M60 90 V116" stroke="#2b3242" stroke-width="4" fill="none" stroke-linecap="round"/></g>` };
  function bossSvg(regionId, size, label) {
    const draw = BOSSES[regionId];
    if (!draw) return "";
    const s = size || 96;
    return `<svg class="bs" viewBox="0 0 120 120" width="${s}" height="${s}" role="img" aria-label="${esc(label || "A boss")}"><style>${BOSS_CSS}</style>${draw()}</svg>`;
  }

  /* ---------- mounts (the mount ladder), 120 x 90; step 0 is on foot: no picture ---------- */
  const MOUNTS = [
    null,
    () => `<rect x="34" y="54" width="10" height="28" rx="3" fill="#7d7f86"/><rect x="74" y="54" width="10" height="28" rx="3" fill="#7d7f86"/>` +
      `<ellipse cx="60" cy="50" rx="32" ry="16" fill="#9a9ca3"/><path d="M86 44 L96 22 L108 28 L104 44 Z" fill="#9a9ca3"/><ellipse cx="104" cy="40" rx="7" ry="6" fill="#c9cbd0"/>` +
      `<path d="M96 22 L92 6 L98 18 Z M101 24 L102 8 L105 22 Z" fill="#7d7f86"/><circle cx="100" cy="30" r="1.4" fill="#2a2a2a"/><path d="M28 46 Q18 50 20 62" stroke="#7d7f86" stroke-width="3" fill="none"/>`,
    () => `<rect x="32" y="52" width="9" height="32" rx="3" fill="#6b4426"/><rect x="78" y="52" width="9" height="32" rx="3" fill="#6b4426"/>` +
      `<ellipse cx="60" cy="48" rx="34" ry="15" fill="#8a5a33"/><path d="M84 42 L94 14 L110 20 L104 44 Z" fill="#8a5a33"/><ellipse cx="108" cy="22" rx="6" ry="8" fill="#8a5a33" transform="rotate(30 108 22)"/>` +
      `<path d="M86 40 L94 14 L98 16 L92 40 Z" fill="#3a2a1c"/><path d="M26 42 Q12 46 14 66" stroke="#3a2a1c" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="104" cy="18" r="1.4" fill="#2a2a2a"/>`,
    () => `<rect x="32" y="52" width="10" height="32" rx="3" fill="#d9dde3"/><rect x="78" y="52" width="10" height="32" rx="3" fill="#d9dde3"/>` +
      `<ellipse cx="60" cy="48" rx="35" ry="16" fill="#eef0f3"/><path d="M84 42 L94 14 L110 20 L104 44 Z" fill="#eef0f3"/><ellipse cx="108" cy="22" rx="6" ry="8" fill="#eef0f3" transform="rotate(30 108 22)"/>` +
      `<path d="M24 44 Q60 30 96 44 L92 64 Q60 70 28 64 Z" fill="#a33a3a"/><path d="M28 62 Q60 68 92 62" stroke="#d9b25f" stroke-width="2.4" fill="none"/>` +
      `<path d="M92 18 L102 12 L110 20" stroke="#c9ced6" stroke-width="4" fill="none"/><path d="M26 42 Q12 46 14 66" stroke="#c9ced6" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="104" cy="19" r="1.4" fill="#2a2a2a"/>`,
    () => `<path class="hr-wing" d="M44 40 Q20 4 60 14 Q56 30 64 40 Z" fill="#c8a45a"/><rect x="34" y="52" width="9" height="30" rx="3" fill="#b8893f"/><rect x="76" y="52" width="9" height="30" rx="3" fill="#b8893f"/>` +
      `<ellipse cx="58" cy="50" rx="32" ry="15" fill="#d9a85a"/><path d="M84 44 Q92 20 104 22 Q112 30 104 44 Z" fill="#f4f0e0"/><path d="M108 28 L118 32 L108 35 Z" fill="#e0a51a"/>` +
      `<circle cx="104" cy="29" r="1.6" fill="#2a2a2a"/><path d="M26 48 Q10 40 12 24" stroke="#b8893f" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M8 22 l4 4 l4 -5" stroke="#8a6430" stroke-width="2" fill="none"/>`,
    () => `<ellipse cx="60" cy="82" rx="40" ry="5" fill="#5ee7ff" opacity=".35"/><path d="M14 58 Q20 40 50 40 H92 Q110 42 108 58 Q100 68 60 68 Q22 68 14 58 Z" fill="#2b3242"/>` +
      `<path d="M30 48 H96" stroke="#5ee7ff" stroke-width="2.4"/><path d="M60 40 L70 24 H84" stroke="#c0c8d8" stroke-width="3" fill="none"/><rect x="20" y="64" width="22" height="7" rx="3.5" fill="#46506a"/>` +
      `<rect x="78" y="64" width="22" height="7" rx="3.5" fill="#46506a"/><circle cx="104" cy="54" r="3" fill="#ffd34d"/>`];
  function mountSvg(step, size, label) {
    const draw = MOUNTS[step];
    if (!draw) return "";
    const s = size || 90;
    return `<svg class="hr" viewBox="0 0 120 90" width="${s}" height="${Math.round(s * 90 / 120)}" role="img" aria-label="${esc(label || "Your mount")}"><style>.hr .hr-wing{transform-box:fill-box;animation:hr-flap 1.2s ease-in-out infinite alternate;transform-origin:right bottom}@keyframes hr-flap{from{transform:rotate(-10deg)}to{transform:rotate(8deg)}}@media (prefers-reduced-motion:reduce){.hr *{animation:none!important}}</style>${draw()}</svg>`;
  }
  /* a companion on its own (the companion ladder): the same drawing as beside the hero, framed */
  function petSvg(step, size, label) {
    if (!step || !PET[step]) return "";
    const box = [null, "88 104 34 34", "88 22 34 30", "0 26 28 30", "92 8 24 20"][step], s = size || 56;
    return `<svg class="hr" viewBox="${box}" width="${s}" height="${s}" role="img" aria-label="${esc(label || "Your companion")}"><style>${HERO_CSS}</style>${PET[step]()}</svg>`;
  }

  /* the hero as Game.compute sees it: age, worn gear and companion in one call */
  const heroOf = (g, size, opts) => heroSvg(g.age.id, size, Object.assign({ equip: g.equip, companion: (g.ladder || {}).companion }, opts || {}));
  /* which gear ids have their own drawing (the rest fall back to the plain look; the self-test checks none do) */
  const DRAWN = new Set([...Object.keys(HEAD), ...Object.keys(BODY), ...Object.keys(WEAPON), ...Object.keys(OFFHAND), ...Object.keys(CLOAK)].filter(k => k !== "none"));
  /* ready-made pieces for the screens (styles inline, so the PC and the phone need no extra CSS) */
  // a region's scene as a banner at the top of its card; greyed while the region is still closed
  const regionBanner = (regionId, title, locked) => `<div class="ga-scene" style="border-radius:10px;overflow:hidden;line-height:0;margin:0 0 10px;${locked ? "filter:grayscale(1);opacity:.55" : ""}">` +
    sceneSvg(regionId, { label: title + (locked ? " (not open yet)" : ""), locked }) + `</div>`;
  /* ---------- fights in motion ----------
     One builder for both: a boss fight (the rounds Game.bossFight worked out) and an expedition's fight. Each round
     the hero lunges and slashes, the enemy flashes and shakes, the damage floats up and its health bar drops; when the
     enemy hits back it lunges and the hero recoils. Then the enemy falls (a win) or the hero falls back (a retreat).
     The keyframes are written for each fight, since the number of rounds differs. Every piece's resting style is its
     final state, so with reduced motion you see how it ended, without the movement. */
  let duelN = 0;
  // how the hero attacks depends on the weapon in hand: swing (sword, stick), thrust (spears), cast (the arcane staff)
  const WEAPON_KIND = { none: "slash", wanderer_weapon: "thrust", squire_weapon: "slash", knight_weapon: "thrust", arcane_weapon: "cast", star_weapon: "slash", find_ring: "slash" };
  const WEAPON_FX = { star_weapon: "#5ee7ff", find_ring: "#ffd34d", arcane_weapon: "#c9bfff" };
  const heroStyle = g => { const w = (g.equip || {}).weapon || "none"; return { heroAttack: WEAPON_KIND[w] || "slash", heroFx: WEAPON_FX[w] || "#ffe08a", pet: +((g.ladder || {}).companion) || 0 }; };
  const ENEMY_SFX = { swing: "hurt", pounce: "hurt", dive: "hurt", lunge: "hurt", slam: "slam", orb: "magic", laser: "zap" };
  const PET_SFX = [null, "hit", "slash", "magic", "zap"];
  function duel(o) {
    const id = "gd" + (++duelN) + Math.random().toString(36).slice(2, 6), step = o.step || 1, pet = +o.pet || 0;
    const rounds = o.rounds || [], st = (o.start || .8) + (o.intro ? 1.2 : 0);
    // when each round starts: a critical hit plays slower, and the companion gets its own turn after the first round
    const ts = []; let cur = st;
    rounds.forEach((r, i) => { ts.push(cur); cur += step * (r.crit ? 1.6 : 1) + (i === 0 && pet ? .9 : 0); });
    const end = cur, T = end + 1.8, pc = t => Math.max(0, Math.min(100, t / T * 100)).toFixed(2) + "%";
    const kf = (name, frames) => `@keyframes ${id}${name}{${frames.sort((a, b) => a[0] - b[0]).map(([t, css]) => `${pc(t)}{${css}}`).join("")}}`;
    const anim = name => `animation:${id}${name} ${T}s linear both`;
    const H = "transform:translateX(0);", tx = x => `transform:translateX(${x});`, F = x => x + "opacity:1;filter:none";
    const heroF = [[0, o.walkIn ? tx("-260%") : H], [o.walkIn ? 1.2 : 0.01, H]], foeF = [[0, H + "opacity:" + (o.foeIn ? 0 : 1) + ";filter:none"], [Math.max(.02, st - .3), F(H)]];
    const css = [], fx = [], sfx = [], atk = o.attack || "lunge", ha = o.heroAttack || "slash";
    const armF = [[0, "transform:rotate(0deg)"]], shakeF = [[0, "transform:none"]], staffF = [[0, "transform:rotate(0deg)"]];
    const swingArm = (a, deg) => armF.push([a - .05, "transform:rotate(0deg)"], [a + .04, "transform:rotate(28deg)"], [a + .13, `transform:rotate(${deg}deg)`], [a + .3, "transform:rotate(0deg)"]);
    const shake = a => shakeF.push([a - .01, "transform:none"], [a + .02, "transform:translate(-4px,2px)"], [a + .05, "transform:translate(4px,-2px)"], [a + .08, "transform:translate(-2px,1px)"], [a + .12, "transform:none"]);
    const flashFoe = (h, hard) => foeF.push([h - .04, F(H)], [h, tx("6px") + `opacity:1;filter:brightness(${hard ? 3 : 2.2})`], [h + .06, tx("-5px") + "opacity:1;filter:brightness(1.6)"], [h + .14, F(H)]);
    // where the hero, the companion and the enemy stand (the companion runs from beside the hero to the enemy)
    const hl = parseFloat(o.heroLeft || "16"), fr = parseFloat(o.foeRight || "16"), hs = o.heroSize || 90, fs = o.foeSize || 90;
    const petHome = `calc(${hl}% + ${Math.round(hs * .78)}px)`, petAway = `calc(${100 - fr}% - ${Math.round(fs * .9)}px)`;
    const petF = [[0, `left:${petHome};transform:none;filter:none`]];
    let fHp = 100, hHp = 100;
    const fBar = [[0, "width:100%"]], hBar = [[0, "width:100%"]];
    if (o.walkIn) sfx.push([.15, "step"], [.55, "step"], [.95, "step"]);
    if (o.intro) {  // the boss's name drops in; it roars (swells twice) and the ground shakes
      foeF.push([.6, F(H)], [.72, F("transform:scale(1.1);")], [.84, F(H)], [.96, F("transform:scale(1.1);")], [1.1, F(H)]);
      shake(.7); sfx.push([.7, "slam"]);
      css.push(kf("in", [[0, "opacity:0;transform:translate(-50%,-18px) scale(1.3)"], [.3, "opacity:1;transform:translate(-50%,0) scale(1)"], [st - .45, "opacity:1;transform:translate(-50%,0) scale(1)"], [st - .15, "opacity:0;transform:translate(-50%,0) scale(1)"], [T, "opacity:0"]]));
    }
    rounds.forEach((r, i) => {
      const t = ts[i], k = r.crit ? 1.6 : 1, h = t + .14 * k;   // h: when the hero's blow lands
      if (ha === "cast") {
        heroF.push([t, H], [t + .1 * k, tx("14%")], [t + .32 * k, H]);
        staffF.push([t, "transform:rotate(0deg)"], [t + .08 * k, "transform:rotate(-28deg)"], [t + .3 * k, "transform:rotate(0deg)"]);
        fx.push(["horb", t, "f", "", k]); sfx.push([t, "magic"]);
      } else if (ha === "thrust") {
        heroF.push([t, H], [t + .13 * k, tx("125%")], [t + .32 * k, H]);
        staffF.push([t, "transform:rotate(0deg)"], [t + .1 * k, "transform:rotate(68deg)"], [t + .2 * k, "transform:rotate(68deg)"], [t + .32 * k, "transform:rotate(0deg)"]);
        fx.push(["pierce", h, "f", "", k]); sfx.push([t + .05, "slash"]);
      } else {
        heroF.push([t, H], [t + .15 * k, tx("110%")], [t + .32 * k, H]);
        staffF.push([t, "transform:rotate(0deg)"], [t + .06 * k, "transform:rotate(-35deg)"], [t + .15 * k, "transform:rotate(80deg)"], [t + .32 * k, "transform:rotate(0deg)"]);
        fx.push(["slash", h, "f", "", k]); sfx.push([t + .05, "slash"]);
      }
      flashFoe(h + .04, r.crit);
      const was = fHp; fHp = Math.max(0, fHp - r.hit / o.foeHp * 100);
      fBar.push([h, `width:${was.toFixed(1)}%`], [h + .16, `width:${fHp.toFixed(1)}%`]);
      fx.push(["dmg", h + .04, "f", "-" + r.hit, k]); sfx.push([h, r.crit ? "crit" : "hit"]);
      if (r.crit) { fx.push(["crit", h, "f", "CRIT!", k], ["flash", h, "f", "", k]); shake(h); }
      if (i === 0 && pet) {   // the companion's turn: no damage of its own, just its help
        const p = t + step * k;
        if (pet === 1) { petF.push([p, `left:${petHome};transform:none;filter:none`], [p + .22, `left:${petAway};transform:translateY(-10px);filter:none`], [p + .3, `left:${petAway};transform:none;filter:none`], [p + .62, `left:${petHome};transform:none;filter:none`]); flashFoe(p + .26); fx.push(["hit", p + .24, "f", ""]); }
        else if (pet === 2) { petF.push([p, `left:${petHome};transform:none;filter:none`], [p + .12, `left:${petHome};transform:translateY(-24px);filter:none`], [p + .3, `left:${petAway};transform:translateY(34px);filter:none`], [p + .66, `left:${petHome};transform:none;filter:none`]); flashFoe(p + .3); fx.push(["slash", p + .28, "f", "", 1]); }
        else if (pet === 3) { petF.push([p, `left:${petHome};transform:none;filter:none`], [p + .15, `left:${petHome};transform:scale(1.35);filter:brightness(1.6) drop-shadow(0 0 8px #9fe8ff)`], [p + .5, `left:${petHome};transform:none;filter:none`]); fx.push(["heal", p + .15, "h", "+ \u2665"]); }
        else { petF.push([p, `left:${petHome};transform:none;filter:none`], [p + .08, `left:${petHome};transform:translateY(-6px);filter:brightness(1.6)`], [p + .3, `left:${petHome};transform:none;filter:none`]); fx.push(["porb", p + .05, "f", ""]); flashFoe(p + .22); }
        sfx.push([p + .2, PET_SFX[pet]]);
      }
      if (r.back) {   // the enemy's own way of attacking; every kind lands at a + .12, when the hero recoils
        const a = t + .5 * k, land = a + .12;
        if (atk === "pounce") foeF.push([a, F(H)], [a + .07, F("transform:translate(-55%,-26px);")], [a + .13, F(tx("-110%"))], [a + .3, F(H)]);
        else if (atk === "dive") foeF.push([a - .12, F(H)], [a + .02, F("transform:translate(12%,-36px);")], [a + .13, F("transform:translate(-110%,6px);")], [a + .3, F(H)]);
        else if (atk === "swing") { foeF.push([a - .05, F(H)], [a + .1, F(tx("-45%"))], [a + .3, F(H)]); swingArm(a, -80); }
        else if (atk === "slam") { foeF.push([a - .12, F(H)], [a, F("transform:translate(-20%,-16px);")], [a + .1, F(tx("-20%"))], [a + .3, F(H)]); swingArm(a, -60); shake(a + .1); fx.push(["wave", a + .1, "f", ""]); }
        else if (atk === "orb" || atk === "laser") { foeF.push([a - .12, F(H)], [a, H + `opacity:1;filter:brightness(1.7) drop-shadow(0 0 8px ${o.fxColor || "#7dffb0"})`], [a + .2, F(H)]); fx.push([atk, a, "f", ""]); }
        else foeF.push([a, F(H)], [land, F(tx("-110%"))], [a + .28, F(H)]);
        heroF.push([land - .02, H], [land + .02, tx("-7px")], [land + .08, tx("5px")], [land + .16, H]);
        const hw = hHp; hHp = Math.max(4, hHp - r.back / o.heroHp * 100);
        hBar.push([land, `width:${hw.toFixed(1)}%`], [land + .14, `width:${hHp.toFixed(1)}%`]);
        fx.push(["hit", land, "h", ""], ["dmg", land + .02, "h", "-" + r.back]); sfx.push([land, ENEMY_SFX[atk] || "hurt"]);
      }
    });
    const fallen = "transform:translateY(16px) rotate(80deg);opacity:.2;filter:grayscale(1)", backed = "transform:translateX(-80%)";
    if (o.win) { foeF.push([end + .1, F(H)], [end + .7, fallen]); fBar.push([end, "width:0%"]); sfx.push([end + .3, o.banner ? "win" : "hit"]); }
    else {   // the hero backs off; the enemy cheers (two hops)
      heroF.push([end + .1, H], [end + .7, backed]);
      foeF.push([end + .7, F(H)], [end + .85, F("transform:translateY(-14px);")], [end + 1, F(H)], [end + 1.15, F("transform:translateY(-12px);")], [end + 1.3, F(H)]);
      sfx.push([end + .3, "retreat"]);
    }
    for (const x of o.moreSfx || []) sfx.push(x);
    css.push(kf("h", heroF), kf("f", foeF), kf("fb", fBar), kf("hb", hBar), kf("arm", armF), kf("sk", shakeF), kf("st", staffF), kf("pt", petF),
      `.${id} .fa-arm{${anim("arm")}}.${id} svg.hr .hr-staff{${anim("st")};transform-origin:31px 86px}`);
    // the flashes, projectiles and numbers: each with its own short keyframes
    const once = (n, t, on, off, len) => css.push(kf(n, [[0, off], [t, off], [t + .03, on], [t + (len || .2), on], [t + (len || .2) + .08, off], [T, off]]));
    const bits = fx.map(([kind, t, who, txt, k], j) => {
      const n = "x" + j, at = who === "f" ? `right:${fr}%` : `left:${hl}%`, col = o.fxColor || "#7dffb0", hc = o.heroFx || "#ffe08a", big = (k || 1) > 1;
      if (kind === "horb") { css.push(kf(n, [[0, `opacity:0;left:${hl + 8}%`], [t, `opacity:0;left:${hl + 8}%`], [t + .03, `opacity:1;left:${hl + 8}%`], [t + .14 * (k || 1), `opacity:1;left:${100 - fr - 10}%`], [t + .14 * (k || 1) + .06, `opacity:0;left:${100 - fr - 8}%`], [T, "opacity:0"]]));
        return `<span class="gd-fx" style="left:${hl + 8}%;bottom:48%;width:${big ? 26 : 18}px;height:${big ? 26 : 18}px;border-radius:50%;background:radial-gradient(circle,#fff 0 25%,${hc} 55%,transparent 72%);box-shadow:0 0 12px ${hc};opacity:0;${anim(n)}"></span>`; }
      if (kind === "porb") { css.push(kf(n, [[0, `opacity:0;left:${petHome}`], [t, `opacity:0;left:${petHome}`], [t + .02, `opacity:1;left:${petHome}`], [t + .16, `opacity:1;left:${petAway}`], [t + .22, `opacity:0;left:${petAway}`], [T, "opacity:0"]]));
        return `<span class="gd-fx" style="left:${petHome};bottom:58%;width:10px;height:10px;border-radius:50%;background:#5ee7ff;box-shadow:0 0 10px #5ee7ff;opacity:0;${anim(n)}"></span>`; }
      if (kind === "orb") { css.push(kf(n, [[0, "opacity:0;left:70%"], [t, "opacity:0;left:70%"], [t + .02, "opacity:1;left:70%"], [t + .12, "opacity:1;left:24%"], [t + .2, "opacity:0;left:22%"], [T, "opacity:0;left:22%"]]));
        return `<span class="gd-fx" style="left:70%;bottom:40%;width:18px;height:18px;border-radius:50%;background:radial-gradient(circle,#fff 0 25%,${col} 55%,transparent 72%);box-shadow:0 0 12px ${col};opacity:0;${anim(n)}"></span>`; }
      if (kind === "laser") { css.push(kf(n, [[0, "opacity:0;transform:scaleX(0)"], [t, "opacity:0;transform:scaleX(0)"], [t + .02, "opacity:1;transform:scaleX(.1)"], [t + .1, "opacity:1;transform:scaleX(1)"], [t + .18, "opacity:1;transform:scaleX(1)"], [t + .26, "opacity:0;transform:scaleX(1)"], [T, "opacity:0"]]));
        return `<span class="gd-fx" style="left:24%;right:24%;bottom:46%;height:5px;border-radius:3px;background:${col};box-shadow:0 0 10px ${col},0 0 3px #fff inset;transform-origin:right center;opacity:0;${anim(n)}"></span>`; }
      if (kind === "wave") { css.push(kf(n, [[0, "opacity:0;left:66%"], [t, "opacity:0;left:66%"], [t + .02, "opacity:.9;left:62%"], [t + .12, "opacity:.9;left:26%"], [t + .2, "opacity:0;left:22%"], [T, "opacity:0;left:22%"]]));
        return `<span class="gd-fx" style="left:66%;bottom:1px;width:46px;height:12px;border-radius:50%;border:3px solid rgba(255,255,255,.85);border-bottom-color:transparent;opacity:0;${anim(n)}"></span>`; }
      if (kind === "dmg" || kind === "heal") { css.push(kf(n, [[0, "opacity:0;transform:translateY(0)"], [t, "opacity:0;transform:translateY(0)"], [t + .05, "opacity:1;transform:translateY(-4px)"], [t + .6, "opacity:0;transform:translateY(-26px)"], [T, "opacity:0;transform:translateY(-26px)"]]));
        return `<span class="gd-fx" style="${at};bottom:62%;font:800 ${big ? 22 : 15}px system-ui,sans-serif;color:${kind === "heal" ? "#7dffb0" : who === "f" ? "#ffd34d" : "#ff6b6b"};text-shadow:0 1px 2px #000;opacity:0;${anim(n)}">${txt}</span>`; }
      if (kind === "crit") { css.push(kf(n, [[0, "opacity:0;transform:scale(.5)"], [t, "opacity:0;transform:scale(.5)"], [t + .06, "opacity:1;transform:scale(1.25)"], [t + .5, "opacity:1;transform:scale(1)"], [t + .7, "opacity:0;transform:scale(1)"], [T, "opacity:0"]]));
        return `<span class="gd-fx" style="right:calc(${fr}% + 8px);top:22%;font:900 17px system-ui,sans-serif;color:#ff9a3d;text-shadow:0 1px 3px #000,0 0 8px #ffd34d;opacity:0;${anim(n)}">CRIT!</span>`; }
      if (kind === "flash") { once(n, t, "opacity:.55", "opacity:0", .04); return `<span class="gd-fx" style="inset:0;background:#fff;opacity:0;${anim(n)}"></span>`; }
      css.push(kf(n, [[0, "opacity:0;transform:scale(.4) rotate(-20deg)"], [t, "opacity:0;transform:scale(.4) rotate(-20deg)"], [t + .05, "opacity:1;transform:scale(1) rotate(0)"], [t + .2, "opacity:0;transform:scale(1.3) rotate(10deg)"], [T, "opacity:0"]]));
      const sz = big ? 86 : 58;
      if (kind === "slash") return `<svg class="gd-fx" viewBox="0 0 60 60" width="${sz}" height="${sz}" style="${at};bottom:28%;opacity:0;${anim(n)}" aria-hidden="true"><path d="M8 50 Q30 34 52 8" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M14 52 Q34 38 54 16" stroke="${hc}" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;
      if (kind === "pierce") return `<svg class="gd-fx" viewBox="0 0 80 20" width="${sz + 20}" height="${Math.round((sz + 20) / 4)}" style="right:calc(${fr}% + 20px);bottom:44%;opacity:0;${anim(n)}" aria-hidden="true"><path d="M2 10 H70" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M10 5 H60 M10 15 H60" stroke="${hc}" stroke-width="1.6" stroke-linecap="round"/><path d="M66 3 L78 10 L66 17 Z" fill="#fff"/></svg>`;
      return `<svg class="gd-fx" viewBox="0 0 40 40" width="40" height="40" style="${at};bottom:34%;opacity:0;${anim(n)}" aria-hidden="true"><path d="M20 2 L24 15 L38 14 L27 22 L33 36 L20 27 L7 36 L13 22 L2 14 L16 15 Z" fill="${who === "f" ? "#ffd34d" : "#ff6b6b"}"/></svg>`;
    });
    if (o.banner) css.push(kf("bn", [[0, "opacity:0;transform:translateX(-50%) scale(.6)"], [end + .6, "opacity:0;transform:translateX(-50%) scale(.6)"], [end + .9, "opacity:1;transform:translateX(-50%) scale(1.1)"], [end + 1.1, "opacity:1;transform:translateX(-50%) scale(1)"], [T, "opacity:1;transform:translateX(-50%) scale(1)"]]));
    const bar = (side, name, color, rest) => `<div style="position:absolute;top:8px;${side}:10px;width:30%;height:7px;border-radius:4px;background:rgba(0,0,0,.45);overflow:hidden"><i style="display:block;height:100%;background:${color};width:${rest}%;${anim(name)}"></i></div>`;
    const sfxAttr = JSON.stringify(sfx.sort((a, b) => a[0] - b[0]).map(([t, n]) => [+t.toFixed(2), n]));
    return `<div class="ga-duel ${id}" role="img" aria-label="${esc(o.label || "")}" data-key="${esc(o.key || o.label || id)}" data-sfx='${sfxAttr}' style="position:relative;border-radius:12px;overflow:hidden;line-height:0;margin:0 0 10px">` +
      `<style>.ga-duel .gd-fx{position:absolute;pointer-events:none;line-height:1}${css.join("")}@media (prefers-reduced-motion:reduce){.ga-duel *{animation:none!important}.ga-duel .gd-fx{display:none}}</style>` +
      `<div style="${anim("sk")}">` + sceneSvg(o.region, { height: o.height || 160, label: "" }) + `</div>` +
      bar("left", "hb", "#4ade80", hHp.toFixed(1)) + bar("right", "fb", "#f87171", o.win ? 0 : fHp.toFixed(1)) +
      `<div style="position:absolute;bottom:2px;left:${hl}%;${o.win ? "" : backed};${anim("h")}">${o.hero}</div>` +
      `<div style="position:absolute;bottom:3px;right:${fr}%;transform-origin:bottom center;${o.win ? fallen : ""};${anim("f")}">${o.foe}</div>` +
      (pet ? `<div class="gd-pet" style="position:absolute;bottom:${pet === 1 ? 2 : 52}%;left:${petHome};${anim("pt")}">${petSvg(pet, pet === 1 ? 34 : 30, "Your companion")}</div>` : "") +
      bits.join("") + (o.extra || "") +
      (o.intro ? `<div class="gd-fx" style="top:30px;left:50%;transform:translateX(-50%);font:900 19px system-ui,sans-serif;letter-spacing:.06em;color:#fff;text-shadow:0 2px 4px #000,0 0 10px #b8322f;white-space:nowrap;opacity:0;${anim("in")}">${esc(o.intro.toUpperCase())}</div>` : "") +
      (o.banner ? `<div style="position:absolute;top:24px;left:50%;transform:translateX(-50%);font:900 22px system-ui,sans-serif;letter-spacing:.04em;color:${o.win ? "#ffd34d" : "#e5e7eb"};text-shadow:0 2px 4px #000;white-space:nowrap;${anim("bn")}">${esc(o.banner)}</div>` : "") +
      `</div>`;
  }
  // each boss's signature attack: the troll's club, the warlord's axe, the baron's ground slam, the lich's orb, the core's laser
  const BOSS_ATTACK = { outskirts: { attack: "swing" }, marches: { attack: "swing" }, highlands: { attack: "slam" },
    isles: { attack: "orb", fxColor: "#7dffb0" }, ring: { attack: "laser", fxColor: "#ff3d5a" } };
  // the biggest blow of a fight is a critical hit, when it stands out (30% above the average)
  const markCrit = rounds => { if (rounds.length < 2) return rounds; const avg = rounds.reduce((n, r) => n + r.hit, 0) / rounds.length;
    let bi = 0; rounds.forEach((r, i) => { if (r.hit > rounds[bi].hit) bi = i; });
    return rounds.map((r, i) => i === bi && r.hit >= avg * 1.3 ? Object.assign({}, r, { crit: true }) : r); };
  // a boss fight: the hero against the boss, round by round as Game.bossFight told it
  function fightScene(g, boss) {
    const lines = Game.bossFight(g, boss), f = lines.fight || { heroHp: 100, bossHp: 100, rounds: [{ hit: 100, back: 0 }] };
    return duel(Object.assign({ region: boss.region, hero: heroOf(g, 92, { companion: 0 }), foe: bossSvg(boss.region, 104, boss.title), rounds: markCrit(f.rounds), heroHp: f.heroHp, foeHp: f.bossHp,
      win: true, banner: "Victory!", intro: boss.title, label: `Your hero fights ${boss.title} and wins`, key: "boss:" + boss.id, start: 1, step: 1, heroSize: 92, foeSize: 104 },
      heroStyle(g), BOSS_ATTACK[boss.region] || {}));
  }
  // the bubbles and coins over an expedition's replay
  const BUBBLE = "position:absolute;left:50%;transform:translateX(-50%);background:rgba(255,255,255,.93);color:#222;border-radius:10px;padding:5px 10px;font:600 12.5px/1.3 system-ui,sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.25)";
  /* ---------- expeditions in motion ----------
     Live: while you study with a destination, the hero walks through that region's scene (with its companion).
     Replay: when a trip comes back (or after the daily scout), it plays in about six seconds: walking in, what was
     found, the fight (a win, or a retreat), then the coins. Every piece rests in its final state, so with reduced
     motion (or once it's over) you see the outcome without the movement. */
  const EXP_CSS = `.ga-exp{position:relative;border-radius:12px;overflow:hidden;line-height:0;margin:0 0 10px}
.ga-exp .ga-walker{position:absolute;bottom:2px;left:0;width:100%;height:100%;pointer-events:none}
.ga-exp .ga-walk{position:absolute;bottom:2px;animation:ga-across 16s linear infinite}
.ga-exp .ga-bubble{position:absolute;top:8px;left:50%;transform:translateX(-50%);background:rgba(255,255,255,.92);color:#222;border-radius:10px;padding:5px 10px;font:600 12.5px/1.3 system-ui,sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.25)}
@keyframes ga-across{from{transform:translateX(-90px)}to{transform:translateX(calc(100vw))}}
@media (prefers-reduced-motion:reduce){.ga-exp *{animation:none!important}.ga-exp .ga-walk{left:30%}}`;
  /* ---------- expedition foes: six kinds, each with its own look, idle and attack ----------
     Every named foe (game.js REGIONS) maps to its nearest kind; colours come from the region (body, glowing eyes).
     They face left, towards the hero. The part that swings (class fa-arm) turns around its shoulder. */
  const FOE_TINT = { outskirts: ["#5b6b3f", "#ffd34d"], marches: ["#44545e", "#ff9a3d"], highlands: ["#566078", "#9fe8ff"], isles: ["#3a2d63", "#7dffb0"], ring: ["#262e4a", "#ff3d5a"] };
  const FOE_KIND = [[/goose|wyvern|harp|drake/i, "flyer"], [/ghost|wisp|wraith|witch|elemental|imp/i, "spirit"],
    [/golem|guardian|\bai\b|drone|mech|books/i, "construct"], [/yeti|giant|warden/i, "giant"],
    [/\brats?\b|boar|pike|wolf|sphinx|kraken|hound|crawler/i, "beast"]];
  const foeKind = name => (FOE_KIND.find(([re]) => re.test(name || "")) || [0, "humanoid"])[1];
  // how each kind attacks in a fight (see duel), and how big it stands
  const KIND_ATTACK = { beast: "pounce", humanoid: "swing", flyer: "dive", spirit: "orb", construct: "slam", giant: "slam" };
  const KIND_SIZE = { beast: 1, humanoid: .95, flyer: .9, spirit: .9, construct: 1.1, giant: 1.3 };
  const FOE_CSS = `.fo .fa-body{animation:fo-breath 2.8s ease-in-out infinite;transform-box:fill-box;transform-origin:bottom}
.fo .fa-float{animation:fo-float 2.4s ease-in-out infinite}.fo .fa-eye{animation:fo-eye 2.2s ease-in-out infinite}
.fo .fa-flap{animation:fo-flap .5s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:bottom right}
@keyframes fo-breath{0%,100%{transform:scale(1,1)}50%{transform:scale(1.02,1.05)}}@keyframes fo-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes fo-eye{0%,100%{opacity:.7}50%{opacity:1}}@keyframes fo-flap{from{transform:rotate(-20deg)}to{transform:rotate(16deg)}}
@media (prefers-reduced-motion:reduce){.fo *{animation:none!important}}`;
  const FOES = {
    beast: (b, e) => `<g class="fa-body"><path d="M66 50 q10 -6 10 -16" stroke="${b}" stroke-width="4" fill="none" stroke-linecap="round"/>` +
      `<rect x="28" y="58" width="6" height="18" rx="2.5" fill="${b}"/><rect x="56" y="58" width="6" height="18" rx="2.5" fill="${b}"/>` +
      `<ellipse cx="46" cy="52" rx="24" ry="13" fill="${b}"/><path d="M24 40 L28 28 L34 38 Z" fill="${b}"/>` +
      `<circle cx="22" cy="48" r="11" fill="${b}"/><path d="M12 50 L2 54 L12 57 Z" fill="${b}"/><path d="M5 55 l2 4 l2 -3 l2 3 l2 -4" stroke="#f4f0e0" stroke-width="1.4" fill="none"/>` +
      `<circle class="fa-eye" cx="18" cy="45" r="2.6" fill="${e}"/><rect x="22" y="70" width="6" height="7" rx="2.5" fill="${b}"/><rect x="50" y="70" width="6" height="7" rx="2.5" fill="${b}"/></g>`,
    humanoid: (b, e) => `<g class="fa-body"><rect x="32" y="56" width="7" height="22" rx="3" fill="${b}"/><rect x="43" y="56" width="7" height="22" rx="3" fill="${b}"/>` +
      `<path d="M28 60 L30 34 Q41 28 52 34 L54 60 Z" fill="${b}"/><path d="M29 34 Q41 40 53 34" stroke="${e}" stroke-width="1.2" fill="none" opacity=".5"/>` +
      `<path d="M30 26 Q30 8 41 8 Q52 8 52 26 L52 32 Q41 36 30 32 Z" fill="${b}"/><path d="M33 22 H49" stroke="#000" stroke-width="5" opacity=".35"/>` +
      `<circle class="fa-eye" cx="37" cy="22" r="1.8" fill="${e}"/><circle class="fa-eye" cx="45" cy="22" r="1.8" fill="${e}"/>` +
      `<rect x="52" y="36" width="6" height="18" rx="3" fill="${b}"/></g>` +
      `<g class="fa-arm" style="transform-box:view-box;transform-origin:30px 38px"><path d="M30 38 L22 52" stroke="${b}" stroke-width="6" stroke-linecap="round"/>` +
      `<path d="M21 52 L10 26" stroke="#c9ced6" stroke-width="3.4" stroke-linecap="round"/><path d="M17 50 L25 47" stroke="#8a6a3a" stroke-width="3"/></g>`,
    flyer: (b, e) => `<g class="fa-float"><path class="fa-flap" d="M46 40 Q40 10 64 12 Q58 26 58 40 Z" fill="${b}" opacity=".8"/>` +
      `<ellipse cx="46" cy="44" rx="18" ry="9" fill="${b}"/><path d="M62 44 L78 40 L74 48 Z" fill="${b}"/>` +
      `<circle cx="28" cy="38" r="8" fill="${b}"/><path d="M20 38 L8 41 L20 43 Z" fill="#e0a51a"/><circle class="fa-eye" cx="26" cy="36" r="2" fill="${e}"/>` +
      `<path class="fa-flap" d="M42 42 Q30 16 52 18 Q48 30 50 42 Z" fill="${b}"/><path d="M40 52 l-2 8 M50 52 l2 8" stroke="${b}" stroke-width="2.4"/></g>`,
    spirit: (b, e) => `<g class="fa-float"><circle class="fa-eye" cx="40" cy="38" r="26" fill="${e}" opacity=".12"/>` +
      `<path d="M18 70 Q12 40 24 26 Q32 12 40 12 Q48 12 56 26 Q68 40 62 70 Q56 62 50 70 Q45 62 40 70 Q35 62 30 70 Q24 62 18 70 Z" fill="${b}" opacity=".92"/>` +
      `<path d="M20 44 Q8 40 6 30 M60 44 Q72 40 74 30" stroke="${b}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>` +
      `<ellipse class="fa-eye" cx="33" cy="34" rx="3" ry="4.4" fill="${e}"/><ellipse class="fa-eye" cx="47" cy="34" rx="3" ry="4.4" fill="${e}"/>` +
      `<path d="M34 48 Q40 52 46 48" stroke="${e}" stroke-width="1.6" fill="none" opacity=".7"/></g>`,
    construct: (b, e) => `<g class="fa-body"><rect x="30" y="62" width="9" height="16" rx="2" fill="${b}"/><rect x="45" y="62" width="9" height="16" rx="2" fill="${b}"/>` +
      `<rect x="24" y="32" width="36" height="32" rx="4" fill="${b}"/><path d="M28 40 H56 M28 56 H56" stroke="#000" stroke-width="1.2" opacity=".3"/>` +
      `<rect x="31" y="12" width="22" height="18" rx="3" fill="${b}"/><rect x="34" y="18" width="16" height="5" rx="2" fill="#000" opacity=".5"/>` +
      `<rect class="fa-eye" x="35" y="19" width="14" height="3" rx="1.5" fill="${e}"/><circle class="fa-eye" cx="42" cy="48" r="4" fill="${e}" opacity=".8"/>` +
      `<rect x="60" y="34" width="9" height="24" rx="3" fill="${b}"/></g>` +
      `<g class="fa-arm" style="transform-box:view-box;transform-origin:24px 36px"><rect x="14" y="34" width="10" height="26" rx="3" fill="${b}"/><rect x="11" y="56" width="15" height="10" rx="3" fill="${b}"/></g>`,
    giant: (b, e) => `<g class="fa-body"><rect x="28" y="60" width="11" height="19" rx="4" fill="${b}"/><rect x="47" y="60" width="11" height="19" rx="4" fill="${b}"/>` +
      `<path d="M22 64 Q18 30 43 22 Q68 30 64 64 Z" fill="${b}"/><path d="M28 40 q4 4 8 0 M44 46 q4 4 8 0 M34 56 q4 4 8 0" stroke="#fff" stroke-width="1" opacity=".25" fill="none"/>` +
      `<circle cx="43" cy="18" r="10" fill="${b}"/><circle class="fa-eye" cx="39" cy="17" r="2" fill="${e}"/><circle class="fa-eye" cx="47" cy="17" r="2" fill="${e}"/>` +
      `<path d="M39 24 H47" stroke="#000" stroke-width="1.4" opacity=".4"/><rect x="62" y="34" width="9" height="24" rx="4.5" fill="${b}"/></g>` +
      `<g class="fa-arm" style="transform-box:view-box;transform-origin:24px 34px"><rect x="14" y="32" width="10" height="24" rx="5" fill="${b}"/><circle cx="18" cy="58" r="7" fill="${b}"/></g>` };
  function foeSvg(regionId, size, label, kind) {
    const [b, e] = FOE_TINT[regionId] || FOE_TINT.outskirts, s = size || 70, k = FOES[kind] ? kind : foeKind(label);
    return `<svg class="fo" viewBox="0 0 80 80" width="${s}" height="${s}" role="img" aria-label="${esc(label || "A foe")}" data-kind="${k}"><style>${FOE_CSS}</style>${FOES[k](b, e)}</svg>`;
  }
  // the live walk: the hero (and companion) crossing the destination's scene while you study
  function expeditionLive(g, place) {
    if (!place) return "";
    return `<div class="ga-exp" role="img" aria-label="Your hero is out at ${esc(place.title)}"><style>${EXP_CSS}</style>` + sceneSvg(place.region, { height: 150, label: "" }) +
      `<div class="ga-walker"><div class="ga-walk">${heroOf(g, 80, { mood: "away" })}</div></div>` +
      `<div class="ga-bubble">Out at ${esc(place.title)}</div></div>`;
  }
  // the replay of one finished trip (res: what Game.resolve returned): walk in, what was found, the fight, the coins
  function expeditionReplay(g, res) {
    const place = Game.PLACES.find(p => p.id === res.place);
    if (!place) return "";
    const ev = res.events || [], found = (ev[1] || "").replace(/\.$/, ""), fight = (ev[2] || "").replace(/\.$/, "");
    const foe = fight.replace(/^(Beat|Ran into) /, "").replace(/ and had to fall back$/, "");
    // a win: three exchanges that wear the foe down; a retreat: the foe hits harder and the hero backs off
    const rounds = res.ok ? [{ hit: 40, back: 12 }, { hit: 35, back: 8 }, { hit: 25, back: 0 }] : [{ hit: 20, back: 30 }, { hit: 15, back: 35 }];
    if (res.ok && res.coins % 3 === 0) rounds[0] = Object.assign({}, rounds[0], { hit: 55, crit: true });   // now and then, a critical first blow
    // the same timeline as duel(): the companion's turn and a critical hit make the fight a little longer
    const more = (+((g.ladder || {}).companion) ? .9 : 0) + (rounds[0].crit ? .6 : 0);
    const T = 2.6 + rounds.length + more + 1.8, show = (a, b) => `@keyframes {N}{0%,${(a / T * 100).toFixed(1)}%{opacity:0}${((a + .2) / T * 100).toFixed(1)}%,${(b / T * 100).toFixed(1)}%{opacity:1}${((b + .2) / T * 100).toFixed(1)}%,100%{opacity:0}}`;
    const id = "gr" + Math.random().toString(36).slice(2, 7), endAt = 2.6 + rounds.length + more + .8;
    const extra = `<style>${show(0.9, 2.7).replace("{N}", id + "a")}@keyframes ${id}b{0%,${(endAt / T * 100).toFixed(1)}%{opacity:0;transform:translateX(-50%) translateY(8px)}${((endAt + .3) / T * 100).toFixed(1)}%,100%{opacity:1;transform:translateX(-50%)}}</style>` +
      `<div class="gd-txt" style="${BUBBLE};top:8px;opacity:0;animation:${id}a ${T}s linear both">${esc(found)}</div>` +
      `<div class="gd-txt" style="${BUBBLE};top:8px;animation:${id}b ${T}s linear both">${esc(res.ok ? "Beat " + foe : "Fell back from " + foe)} &middot; <b style="color:#b8860b">+${res.coins} coins</b>${res.find ? " &middot; a rare find!" : ""}</div>`;
    const fsz = Math.round((56 + place.ri * 6) * KIND_SIZE[foeKind(foe)]);
    return `<div class="ga-exp play ${res.ok ? "win" : "lose"}">` + duel(Object.assign({ region: place.region, hero: heroOf(g, 80, { companion: 0 }), heroSize: 80, foeSize: fsz,
      key: "exp:" + res.place + ":" + (res.at || "") + ":" + res.coins, moreSfx: [[endAt + .3, "coins"]], foe: foeSvg(place.region, fsz, foe),
      rounds, heroHp: 100, foeHp: 100, win: !!res.ok, walkIn: true, foeIn: true, start: 2.6, step: 1, height: 150,
      label: `${place.title}: ${ev.join(" ")}`, extra }, heroStyle(g), { attack: KIND_ATTACK[foeKind(foe)], fxColor: (FOE_TINT[place.region] || FOE_TINT.outskirts)[1] })) + `</div>`;
  }

  /* ---------- the hero's home (the Home ladder), 160 x 100; drawn behind the hero on the Hero page ---------- */
  const HOMES = [
    () => `<path d="M0 100 V58 Q80 6 160 58 V100 H136 V74 Q80 36 24 74 V100 Z" fill="#9a9184"/><path d="M0 58 Q80 6 160 58" fill="none" stroke="#7d756a" stroke-width="3"/>` +
      `<path d="M8 66 l14 -9 M40 40 l10 -6 M110 34 l10 6 M138 57 l14 9" stroke="#7d756a" stroke-width="1.4"/><rect x="50" y="88" width="56" height="9" rx="4.5" fill="#8c3b3b"/>` +
      `<ellipse cx="55" cy="89" rx="8" ry="5" fill="#e9e1cf"/><path d="M118 97 q5 -13 10 0 z" fill="#ffb347"/><path d="M120.5 97 q2.5 -7 5 0 z" fill="#fff1a8"/>`,
    () => `<path d="M26 98 L80 26 L134 98 Z" fill="#c9b48a"/><path d="M80 26 L71 98 H89 Z" fill="#5b4030"/><path d="M80 26 L134 98" stroke="#a8935f" stroke-width="2"/>` +
      `<rect x="100" y="64" width="13" height="11" fill="#a8452f" transform="rotate(-25 106 70)"/><rect x="46" y="72" width="11" height="10" fill="#5d7a4a" transform="rotate(20 51 77)"/>` +
      `<path d="M80 26 V12" stroke="#5b4030" stroke-width="2"/><path d="M80 12 l11 3.5 l-11 3.5 z" fill="#a8452f"/>`,
    () => `<rect x="30" y="42" width="100" height="56" fill="#b9875a"/><path d="M24 44 L80 12 L136 44 Z" fill="#7a4a2c"/><path d="M30 68 H130" stroke="#8c6a45" stroke-width="2"/>` +
      `<rect x="40" y="50" width="16" height="13" fill="#ffd77a" class="sc-glow"/><rect x="104" y="50" width="16" height="13" fill="#5b4a3a"/><rect x="70" y="74" width="20" height="24" fill="#5b4030"/>` +
      `<path d="M130 58 h16" stroke="#6b4a2c" stroke-width="2"/><rect x="134" y="60" width="12" height="11" fill="#e6c579" stroke="#6b4a2c"/>`,
    () => `<rect x="44" y="48" width="72" height="50" fill="#efe3c8"/><path d="M36 52 L80 20 L124 52 Z" fill="#c4773d"/><rect x="100" y="24" width="8" height="18" fill="#8c6a45"/>` +
      `<rect x="72" y="70" width="16" height="28" fill="#6b4a2c"/><rect x="52" y="60" width="14" height="12" fill="#9fd3ff" stroke="#6b4a2c"/><rect x="94" y="60" width="14" height="12" fill="#9fd3ff" stroke="#6b4a2c"/>` +
      `<path d="M2 92 H42 M118 92 H158 M2 86 H42 M118 86 H158" stroke="#a07a4c" stroke-width="2"/>` + [8, 18, 28, 124, 136, 148].map((x, i) =>
      `<path d="M${x} 98 v-10" stroke="#5d8a4a" stroke-width="2"/><circle cx="${x}" cy="86" r="3.4" fill="${["#e85d75", "#f2c230", "#b07ee8"][i % 3]}"/>`).join(""),
    () => `<rect x="44" y="34" width="72" height="64" fill="#8d96a3"/><path d="M44 34 v-8 h10 v8 h8 v-8 h10 v8 h8 v-8 h10 v8 h8 v-8 h10 v8" fill="#8d96a3"/>` +
      `<path d="M70 98 V78 Q80 66 90 78 V98 Z" fill="#4a3a2a"/><rect x="56" y="48" width="8" height="14" rx="4" fill="#2e333b"/><rect x="96" y="48" width="8" height="14" rx="4" fill="#2e333b"/>` +
      `<path d="M50 44 H110 M50 66 H110" stroke="#7b8490" stroke-width="1.4"/><path d="M80 26 V6" stroke="#5b4030" stroke-width="2"/><path d="M80 6 l16 5 l-16 5 z" fill="#b8322f"/>`,
    () => `<rect x="64" y="30" width="32" height="68" fill="#5c4fb0"/><path d="M58 32 L80 0 L102 32 Z" fill="#3b2f7a"/><circle class="sc-glow" cx="80" cy="-2" r="5" fill="#c9bfff"/>` +
      `<rect x="74" y="44" width="12" height="16" rx="6" fill="#e2d8ff" class="sc-glow"/><path d="M72 98 V82 Q80 74 88 82 V98 Z" fill="#2e2a55"/>` +
      `<path d="M64 66 H96" stroke="#a99be8" stroke-width="1.6"/><circle cx="56" cy="50" r="1.6" fill="#e2d8ff" class="sc-twinkle"/><circle cx="106" cy="40" r="1.4" fill="#e2d8ff" class="sc-twinkle"/>`,
    () => `<g class="sc-drift"><ellipse cx="80" cy="78" rx="62" ry="10" fill="#46506a"/><path d="M36 78 Q80 104 124 78" fill="#2b3242"/>` +
      `<path d="M46 76 Q46 40 80 40 Q114 40 114 76 Z" fill="#9fe8ff" opacity=".45"/><path d="M46 76 Q46 40 80 40 Q114 40 114 76" fill="none" stroke="#c0c8d8" stroke-width="2"/>` +
      `<rect x="66" y="56" width="28" height="20" fill="#c0c8d8"/><rect x="72" y="62" width="16" height="6" fill="#5ee7ff" class="sc-glow"/><path d="M80 40 V22" stroke="#c0c8d8" stroke-width="2"/>` +
      `<circle class="sc-glow" cx="80" cy="20" r="3" fill="#ff3d5a"/><path d="M60 90 l-6 10 M100 90 l6 10" stroke="#5ee7ff" stroke-width="3" opacity=".5"/></g>`];
  function homeSvg(step, size, label) {
    const draw = HOMES[Math.max(0, Math.min(HOMES.length - 1, +step || 0))], s = size || 160;
    return `<svg class="sc" viewBox="0 -8 160 108" width="${s}" height="${Math.round(s * 108 / 160)}" role="img" aria-label="${esc(label || "Your home")}"><style>${SC_CSS}</style>${draw()}</svg>`;
  }
  // behind the hero on the Hero page (the box needs position:relative)
  const homeBack = g => `<div class="ga-home" aria-hidden="true" style="position:absolute;left:0;right:0;bottom:6px;display:flex;justify-content:center;opacity:.5;pointer-events:none;line-height:0">${homeSvg((g.ladder || {}).home, 230)}</div>`;

  /* ---------- how the hero feels about your day (when it isn't training or out): a boss beaten in the last two days
     (holds up the trophy), today's goal met (cheers), three or more days missed (tired) ---------- */
  const dayMood = g => g.bossRecent ? "trophy" : g.todayDone ? "cheer" : g.gapDays >= 3 ? "tired" : "";
  const moodText = (g, mood) => ({ away: g.destination ? `Out at ${g.destination.title} while you study` : "", train: "Training while you study",
    trophy: "Showing off the trophy", cheer: "Today's goal done!", tired: `${g.gapDays} days away. Good to see you back` })[mood] || "";

  /* ---------- the trophy shelf: a cup for each boss beaten (grey until then), and the rare finds you own ---------- */
  const FIND_BOX = { head: "14 -12 92 60", body: "24 62 72 60", weapon: "-2 0 54 112", offhand: "80 80 38 42", cloak: "14 64 92 70" };
  function findSvg(item, size) {
    const c = COLORS.knight, box = FIND_BOX[item.slot] || "0 0 120 140";
    let art = "";
    if (item.slot === "head") art = HEAD[item.id](c);
    else if (item.slot === "body") { const [col, bits] = BODY[item.id](c); art = `<path d="${TORSO}" fill="${col}"/>${bits}`; }
    else if (item.slot === "weapon") art = WEAPON[item.id](c);
    else if (item.slot === "offhand") art = OFFHAND[item.id](c);
    else if (item.slot === "cloak") art = CLOAK[item.id](c);
    return `<svg class="hr" viewBox="${box}" width="${size}" height="${size}" role="img" aria-label="${esc(item.title)}"><style>${HERO_CSS}</style>${art}</svg>`;
  }
  const CUP_GEM = { outskirts: "#6f9a4f", marches: "#8a2a2a", highlands: "#9fe8ff", isles: "#7dffb0", ring: "#ff3d5a" };
  const cupSvg = (region, won, label) => `<svg viewBox="0 0 48 56" width="44" height="52" role="img" aria-label="${esc(label)}">` +
    `<g ${won ? "" : 'opacity=".3" filter="grayscale(1)"'}><path d="M10 6 h28 q0 22 -14 24 q-14 -2 -14 -24z" fill="${won ? "#e8c95a" : "#9aa0a8"}" stroke="${won ? "#b8952e" : "#6b7078"}" stroke-width="1.4"/>` +
    `<path d="M10 10 q-8 0 -6 8 q2 5 8 5 M38 10 q8 0 6 8 q-2 5 -8 5" fill="none" stroke="${won ? "#b8952e" : "#6b7078"}" stroke-width="2"/>` +
    `<rect x="21" y="30" width="6" height="10" fill="${won ? "#c9a640" : "#8a9098"}"/><rect x="13" y="40" width="22" height="7" rx="2" fill="${won ? "#8c6a45" : "#6b7078"}"/>` +
    `<circle cx="24" cy="15" r="4.4" fill="${won ? CUP_GEM[region] || "#fff" : "#c0c4ca"}"/></g>${won ? "" : `<text x="24" y="22" text-anchor="middle" font-size="14" font-weight="800" fill="#6b7078" font-family="system-ui,sans-serif">?</text>`}</svg>`;
  function trophyShelf(g) {
    const fig = (pic, cap, title) => `<figure title="${esc(title)}" style="margin:0;width:78px;display:flex;flex-direction:column;align-items:center;gap:2px">${pic}<figcaption style="font-size:11px;line-height:1.25;text-align:center;opacity:.85">${esc(cap)}</figcaption></figure>`;
    const cups = (g.bossList || []).map(b => fig(cupSvg(b.region, b.passed, b.passed ? `Trophy: ${b.title}` : `${b.title}, not beaten yet`), b.passed ? b.title : "Not yet", b.title));
    const finds = Game.GEAR.filter(x => x.find && g.owned && g.owned.has(x.id)).map(x => fig(findSvg(x, 46), x.title, x.title));
    const shelf = items => `<div class="ga-shelf" style="display:flex;flex-wrap:wrap;gap:10px 6px;align-items:flex-end;padding:4px 4px 6px;border-bottom:6px solid #8c6a45;border-radius:0 0 4px 4px">${items.join("")}</div>`;
    return shelf(cups) + `<p style="margin:10px 0 4px;font-size:12.5px;opacity:.8">Rare finds${finds.length ? "" : ": none yet. Expeditions sometimes turn one up."}</p>` + (finds.length ? shelf(finds) : "");
  }

  /* ---------- a coin shower when you buy something (the gear flash comes from flagEquip) ---------- */
  function celebrate(kind) {
    sound.play("buy"); setTimeout(() => sound.play("coins"), 160);
    if (typeof document === "undefined" || !document.body || calm()) return;
    const box = document.createElement("div");
    box.className = "ga-coinshower"; box.setAttribute("aria-hidden", "true");
    box.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden";
    box.innerHTML = `<style>@keyframes ga-coinfall{0%{transform:translateY(-40px) rotate(0)}100%{transform:translateY(105vh) rotate(540deg)}}</style>` +
      Array.from({ length: 28 }, (_, i) => { const w = 14 + (i * 7) % 11;
        return `<svg viewBox="0 0 20 20" width="${w}" height="${w}" style="position:absolute;left:${(i * 37) % 100}%;top:0;animation:ga-coinfall ${(1.1 + ((i * 13) % 7) / 10).toFixed(2)}s ${(((i * 11) % 9) / 20).toFixed(2)}s ease-in both">` +
          `<circle cx="10" cy="10" r="9" fill="#f2c230" stroke="#b8860b" stroke-width="1.6"/><path d="M10 5 v10" stroke="#b8860b" stroke-width="1.6"/></svg>`; }).join("");
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 2600);
  }

  /* fights carry their sound cues (data-sfx: [[seconds, name]]); they play when a fight appears on screen, once */
  const played = new Map();
  function runSfx(el) {
    const key = el.getAttribute("data-key") || "", now = Date.now();
    if (played.has(key) && now - played.get(key) < 8000) return;
    played.set(key, now);
    if (!sound.on()) return;
    let list; try { list = JSON.parse(el.getAttribute("data-sfx") || "[]"); } catch (e) { return; }
    if (calm()) list = list.slice(-1).map(([, n]) => [0, n]);
    for (const [t, n] of list) setTimeout(() => { if (document.contains(el)) sound.play(n); }, t * 1000);
  }
  if (typeof document !== "undefined" && typeof MutationObserver !== "undefined" && document.documentElement)
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) {
      if (n.matches && n.matches(".ga-duel[data-sfx]")) runSfx(n);
      if (n.querySelectorAll) n.querySelectorAll(".ga-duel[data-sfx]").forEach(runSfx);
    } }).observe(document.documentElement, { childList: true, subtree: true });

  // the picture for a ladder's current step: the home, the mount or the companion (nothing for the rank, or a companion on step 0)
  const ladderPic = (ladder, step, title) => ladder === "home" ? homeSvg(step, 110, title) : ladder === "mount" ? mountSvg(step, 96, title) : ladder === "companion" ? petSvg(step, 56, title) : "";

  Object.assign(Game, { heroSvg, heroOf, setLook, look: () => LOOK, HERO_DRAWN: DRAWN, sceneSvg, bossSvg, mountSvg, petSvg, foeSvg, regionBanner, fightScene, ladderPic, expeditionLive, expeditionReplay, foeKind,
    sound, celebrate, flagEquip, dayMood, moodText, homeSvg, homeBack, trophyShelf, skyMood });
})(typeof window !== "undefined" ? window : globalThis);
