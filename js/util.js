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
  globe:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>'
};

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
