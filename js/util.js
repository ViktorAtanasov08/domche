const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const richEsc=s=>esc(s).replace(/&lt;(\/?)b&gt;/g,"<$1b>");
const HEX=/^#[0-9a-f]{6}$/i;
const safeColor=c=>HEX.test(c)?c:"#888888";
const telHref=p=>String(p||"").replace(/[^\d+]/g,"");
const digits=p=>String(p||"").replace(/\D/g,"");
const wifiEsc=s=>String(s).replace(/([\\;,:"])/g,"\\$1");

function localIso(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
function dayIso(offset=0){const d=new Date();d.setDate(d.getDate()+offset);return localIso(d)}
function fmtDay(iso,lang){try{return new Intl.DateTimeFormat(lang,{day:"numeric",month:"short"}).format(new Date(iso+"T12:00:00"))}catch(_){return iso}}
function fmtTime(iso,lang){try{return new Intl.DateTimeFormat(lang,{hour:"2-digit",minute:"2-digit"}).format(new Date(iso))}catch(_){return ""}}
function fmtDateTime(iso,lang){try{return new Intl.DateTimeFormat(lang,{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(iso))}catch(_){return iso}}
function baseUrl(){return location.href.split(/[?#]/)[0]}
function bookingLink(code){return baseUrl()+"?b="+encodeURIComponent(code)}

const ICON={
  logo:'<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#4a2f1d"/><path d="M13 31 32 15l19 16" fill="none" stroke="#e2bd6c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 30v17a3 3 0 0 0 3 3h20a3 3 0 0 0 3-3V30" fill="none" stroke="#e2bd6c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M25.2 38.4a9.6 9.6 0 0 1 13.6 0" fill="none" stroke="#e2bd6c" stroke-width="3.6" stroke-linecap="round"/><circle cx="32" cy="43.6" r="3.1" fill="#e2bd6c"/></svg>',
  prev:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  globe:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
  key:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3M16 7l3 3M14 9l2 2"/></svg>',
  host:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7"/><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9"/></svg>',
  arrow:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
};
/* oversized outline of the logo, used as a faint page backdrop */
const WATERMARK=()=>`<div class="wm" aria-hidden="true"><div class="wm-in"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="1.5" width="61" height="61" rx="15" stroke-width="1.2"/><path d="M13 31 32 15l19 16M19 30v17a3 3 0 0 0 3 3h20a3 3 0 0 0 3-3V30" stroke-width="3.2"/><path d="M25.2 38.4a9.6 9.6 0 0 1 13.6 0" stroke-width="2.6"/><circle cx="32" cy="43.6" r="2.6" fill="currentColor" stroke="none"/></svg></div></div>`;

let toastTimer;
function toast(text){
  const el=document.getElementById("toast");
  el.textContent=text; el.hidden=false;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>{el.hidden=true},5000);
}

function copyText(text,btn,okLabel,failLabel,resetLabel,selectEl){
  const ok=()=>{btn.textContent=okLabel;btn.classList.add("done");setTimeout(()=>{btn.textContent=resetLabel;btn.classList.remove("done")},1600)};
  const fail=()=>{
    if(selectEl){const r=document.createRange();r.selectNodeContents(selectEl);const s=getSelection();s.removeAllRanges();s.addRange(r);}
    btn.textContent=failLabel;setTimeout(()=>{btn.textContent=resetLabel},2500);
  };
  try{navigator.clipboard.writeText(text).then(ok,fail)}catch(_){fail()}
}
/* File contents as base64, without the "data:...;base64," prefix. */
const fileBase64=file=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(",")[1]||"");r.onerror=()=>no(r.error);r.readAsDataURL(file)});
