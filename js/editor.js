const COLOR_FIELDS=[
 ["Страница",[["bg","Фон"],["ink","Текст"],["muted","Второстепенен текст"],["surface","Карти"],["line","Линии и рамки"]]],
 ["Акцент",[["accent","Акцентен цвят"],["accentSoft","Светъл акцент (часове)"]]],
 ["Wi‑Fi карта",[["wifiBg","Фон на картата"],["wifiInk","Текст в картата"]]],
 ["Бутони",[["btnBg","Цвят на бутона"],["btnInk","Текст на бутона"]]]
];
const VAR={bg:"--bg",ink:"--ink",muted:"--muted",surface:"--surface",line:"--line",accent:"--accent",accentSoft:"--accent-soft",wifiBg:"--wifi-bg",wifiInk:"--wifi-ink",btnBg:"--btn-bg",btnInk:"--btn-ink"};
const FONTS={modern:['Модерен','"Bricolage Grotesque",ui-sans-serif,system-ui,sans-serif'],classic:['Класически','"Young Serif",Georgia,serif'],round:['Закръглен','"Nunito",ui-rounded,system-ui,sans-serif']};
const PRESETS={
 auto:{name:"Автоматично",auto:true,sw:["#f6f5f2","#4a2f1d","#e2bd6c","#15110e"]},
 walnut:{name:"Орех и злато",c:{bg:"#f6f5f2",ink:"#1d1a17",muted:"#6b645c",surface:"#ffffff",line:"#e3dfd8",accent:"#a97c2c",accentSoft:"#f3ead7",wifiBg:"#4a2f1d",wifiInk:"#f6eddc",btnBg:"#e2bd6c",btnInk:"#2a1a0e"}},
 minimal:{name:"Минимал",c:{bg:"#ffffff",ink:"#111111",muted:"#666666",surface:"#f6f6f5",line:"#e5e5e5",accent:"#111111",accentSoft:"#f0f0ef",wifiBg:"#111111",wifiInk:"#ffffff",btnBg:"#111111",btnInk:"#ffffff"}},
 sea:{name:"Море",c:{bg:"#f2f7f9",ink:"#0f2a36",muted:"#557380",surface:"#ffffff",line:"#d6e4ea",accent:"#0e7c8c",accentSoft:"#dff0f2",wifiBg:"#0f4c5c",wifiInk:"#eaf6f8",btnBg:"#f2a541",btnInk:"#2b1a00"}},
 olive:{name:"Маслина",c:{bg:"#f4f4ee",ink:"#22261c",muted:"#67705a",surface:"#ffffff",line:"#dfe2d4",accent:"#6b7d3a",accentSoft:"#e9eedb",wifiBg:"#3b4526",wifiInk:"#f1f3e6",btnBg:"#6b7d3a",btnInk:"#ffffff"}},
 coral:{name:"Корал",c:{bg:"#fff7f4",ink:"#2b1714",muted:"#80605a",surface:"#ffffff",line:"#f0dcd5",accent:"#d9573a",accentSoft:"#fde6de",wifiBg:"#2b1714",wifiInk:"#fff1ec",btnBg:"#d9573a",btnInk:"#ffffff"}},
 night:{name:"Нощ",c:{bg:"#121418",ink:"#eef0f3",muted:"#9aa1ad",surface:"#1b1e24",line:"#2c313a",accent:"#7aa2ff",accentSoft:"#1e2740",wifiBg:"#232a3d",wifiInk:"#eef0f3",btnBg:"#7aa2ff",btnInk:"#0b1020"}}
};
const DEFAULT_THEME={preset:"auto",colors:null,btnStyle:"filled",btnRadius:10,cardRadius:14,font:"modern"};
let theme=structuredClone(DEFAULT_THEME);

function sanitizeTheme(raw){
  const t=structuredClone(DEFAULT_THEME);
  if(!raw||typeof raw!=="object") return t;
  if(raw.colors&&typeof raw.colors==="object"&&Object.keys(VAR).every(k=>HEX.test(raw.colors[k]))){
    t.colors={};for(const k in VAR)t.colors[k]=raw.colors[k].toLowerCase();
    t.preset=Object.hasOwn(PRESETS,raw.preset)?raw.preset:"custom";
  }
  if(raw.btnStyle==="filled"||raw.btnStyle==="outline") t.btnStyle=raw.btnStyle;
  const rad=v=>Number.isFinite(v)&&v>=0&&v<=28?Math.round(v):null;
  if(rad(raw.btnRadius)!==null) t.btnRadius=rad(raw.btnRadius);
  if(rad(raw.cardRadius)!==null) t.cardRadius=rad(raw.cardRadius);
  if(Object.hasOwn(FONTS,raw.font)) t.font=raw.font;
  return t;
}

function toHex(v){if(/^#[0-9a-f]{6}$/i.test(v))return v.toLowerCase(); if(/^#[0-9a-f]{3}$/i.test(v))return "#"+[...v.slice(1)].map(c=>c+c).join("").toLowerCase(); return "#000000"}
function currentColors(){
  if(theme.colors) return theme.colors;
  const cs=getComputedStyle(document.documentElement), o={};
  for(const k in VAR){o[k]=toHex(cs.getPropertyValue(VAR[k]).trim())}
  return o;
}
function applyTheme(){
  const r=document.documentElement.style;
  for(const k in VAR){ if(theme.colors) r.setProperty(VAR[k],theme.colors[k]); else r.removeProperty(VAR[k]); }
  if(theme.colors) r.setProperty("color-scheme",lum(theme.colors.bg)<.25?"dark":"light"); else r.removeProperty("color-scheme");
  r.setProperty("--radius-btn",theme.btnRadius+"px");
  r.setProperty("--radius-card",theme.cardRadius+"px");
  r.setProperty("--display",FONTS[theme.font][1]);
  document.body.dataset.btn=theme.btnStyle;
}

function lum(hex){const n=parseInt(hex.slice(1),16);const ch=[n>>16&255,n>>8&255,n&255].map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*ch[0]+.7152*ch[1]+.0722*ch[2]}
function contrast(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}

function renderEditor(){
  const c=currentColors();
  let h=`<div class="ed-s"><div class="ed-t">Готови теми</div><div class="presets">`;
  for(const [id,p] of Object.entries(PRESETS)){
    const sw=p.auto?p.sw:[p.c.bg,p.c.wifiBg,p.c.btnBg,p.c.accent];
    h+=`<button class="pre" data-preset="${id}" aria-pressed="${theme.preset===id}"><span class="sw">${sw.map(x=>`<span style="background:${x}"></span>`).join("")}</span>${p.name}</button>`;
  }
  h+=`</div>${theme.preset==="auto"?'<p style="font-size:12.5px;color:var(--ui-muted)">„Автоматично“ следва светлия или тъмния режим на телефона на госта. Промяна на който и да е цвят създава собствена тема.</p>':''}</div>`;
  for(const [title,fields] of COLOR_FIELDS){
    h+=`<div class="ed-s"><div class="ed-t">${title}</div>`;
    for(const [k,lab] of fields){
      h+=`<div class="crow"><label for="col-${k}">${lab}</label><span class="cpick"><input type="color" id="col-${k}" data-col="${k}" value="${c[k]}"><code id="hex-${k}">${c[k]}</code></span></div>`;
    }
    if(title==="Бутони"){
      h+=`<p class="warn" id="warn-btn" hidden></p>
      <div class="crow"><span>Стил</span><span class="opts"><button class="opt" data-bs="filled" aria-pressed="${theme.btnStyle==='filled'}">Запълнен</button><button class="opt" data-bs="outline" aria-pressed="${theme.btnStyle==='outline'}">Контур</button></span></div>
      <div class="rng"><div><label for="r-btn">Заобленост на бутоните</label><span id="rv-btn">${theme.btnRadius}px</span></div><input type="range" id="r-btn" min="0" max="28" value="${theme.btnRadius}"></div>`;
    }
    if(title==="Wi‑Fi карта") h+=`<p class="warn" id="warn-wifi" hidden></p>`;
    if(title==="Страница") h+=`<p class="warn" id="warn-page" hidden></p>`;
    h+=`</div>`;
  }
  h+=`<div class="ed-s"><div class="ed-t">Форми и шрифт</div>
    <div class="rng"><div><label for="r-card">Заобленост на картите</label><span id="rv-card">${theme.cardRadius}px</span></div><input type="range" id="r-card" min="0" max="28" value="${theme.cardRadius}"></div>
    <div class="crow"><span>Шрифт на заглавията</span></div>
    <div class="opts">${Object.entries(FONTS).map(([id,f])=>`<button class="opt" data-font="${id}" aria-pressed="${theme.font===id}" style="font-family:${f[1].replace(/"/g,"'")}">${f[0]}</button>`).join("")}</div></div>`;
  document.getElementById("ed-body").innerHTML=h;
  checkContrast();
}
function checkContrast(){
  const c=currentColors();
  const w=(id,a,b,msg)=>{const el=document.getElementById(id);if(!el)return;const r=contrast(a,b);el.hidden=r>=4.5;el.textContent=`${msg} (контраст ${r.toFixed(1)}:1, препоръчително поне 4.5:1).`};
  w("warn-btn",c.btnBg,theme.btnStyle==="outline"?c.bg:c.btnInk,theme.btnStyle==="outline"?"Бутонът трудно се вижда на фона":"Текстът на бутона трудно се чете");
  w("warn-wifi",c.wifiBg,c.wifiInk,"Текстът в Wi‑Fi картата трудно се чете");
  w("warn-page",c.bg,c.ink,"Текстът трудно се чете на този фон");
}
function setColor(k,v){
  if(!theme.colors) theme.colors=currentColors();
  theme.colors[k]=v; theme.preset="custom";
  applyTheme();
  document.getElementById("hex-"+k).textContent=v;
  document.querySelectorAll("[data-preset]").forEach(b=>b.setAttribute("aria-pressed","false"));
  checkContrast();
}

const ed=document.getElementById("ed");
function toggleEditor(open){
  ed.hidden=!open;
  const b=document.getElementById("open-ed"); if(b)b.setAttribute("aria-expanded",open);
  document.body.classList.toggle("editing",open);
  if(open)renderEditor();
}

/* Returns true when the click belonged to the editor. */
function editorClick(e,onSave){
  const t=e.target;
  if(t.closest("#open-ed")){toggleEditor(ed.hidden);return true}
  if(t.closest("#ed-close")){toggleEditor(false);return true}
  const p=t.closest("[data-preset]");
  if(p){const id=p.dataset.preset;theme.preset=id;theme.colors=PRESETS[id].auto?null:{...PRESETS[id].c};applyTheme();renderEditor();return true}
  const bs=t.closest("[data-bs]"); if(bs){theme.btnStyle=bs.dataset.bs;applyTheme();renderEditor();return true}
  const f=t.closest("[data-font]"); if(f){theme.font=f.dataset.font;applyTheme();renderEditor();return true}
  if(t.closest("#ed-reset")){theme=structuredClone(DEFAULT_THEME);applyTheme();renderEditor();return true}
  if(t.closest("#ed-save")){onSave(structuredClone(theme));const s=document.getElementById("ed-saved");s.hidden=false;setTimeout(()=>s.hidden=true,2500);return true}
  return false;
}
function editorInput(e){
  const k=e.target.dataset&&e.target.dataset.col; if(k){setColor(k,e.target.value);return true}
  if(e.target.id==="r-btn"){theme.btnRadius=+e.target.value;document.getElementById("rv-btn").textContent=theme.btnRadius+"px";applyTheme();return true}
  if(e.target.id==="r-card"){theme.cardRadius=+e.target.value;document.getElementById("rv-card").textContent=theme.cardRadius+"px";applyTheme();return true}
  return false;
}
