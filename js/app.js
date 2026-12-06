let state={view:"loading",lang:detectLang(),bookingId:null,ownerEmail:null,pid:null,code:"",codeErr:false,editorOpen:false};
let ostate={view:"list",pid:null,tab:"overview",thread:null,bellOpen:false,checking:false,busy:false,linkSent:null,newRes:null,noteEdit:null,flash:"",contentLang:null,ai:null};
let lastNotifAt="";
const root=document.getElementById("root");

function saveSession(){
  if(state.view==="loading")return;
  try{sessionStorage.setItem("tapstay-session",JSON.stringify({view:state.view,bookingId:state.bookingId,pid:state.pid,o:{view:ostate.view,pid:ostate.pid,tab:ostate.tab,thread:ostate.thread}}))}catch(_){}
}
function loadSession(){
  try{return JSON.parse(sessionStorage.getItem("tapstay-session")||"null")}catch(_){return null}
}
function go(view,extra){Object.assign(state,{view},extra||{});render();window.scrollTo(0,0)}
function goOwner(patch){Object.assign(ostate,{bellOpen:false,flash:""},patch);state.view="owner";render();window.scrollTo(0,0)}
function fail(err){console.error(err);toast(H("error")+err.message)}

function render(){
  const ownerSide=state.view==="owner"||state.view==="owner-login";
  const b=state.bookingId&&store.booking(state.bookingId);
  if((state.view==="guest"||state.view==="guest-details")&&!b) state.view="landing";
  if(state.view==="guest-details"&&b.status==="registered") state.view="guest";
  if(state.view==="guest"&&b.status!=="registered") state.view="guest-details";
  if((state.view==="owner"||state.view==="preview")&&!store.owner()) state.view="owner-login";
  if(state.view==="preview"&&!store.property(state.pid)) state.view="owner";

  document.documentElement.lang=state.lang;
  document.documentElement.dir=RTL.has(state.lang)?"rtl":"ltr";
  document.body.className=ownerSide?"owner":"";
  if(state.view!=="preview"&&!ed.hidden) toggleEditor(false);
  if(state.view!=="guest"&&state.view!=="preview"){theme=structuredClone(DEFAULT_THEME);applyTheme()}

  switch(state.view){
    case "loading":root.innerHTML=`<div class="wrap"><div class="gtop"><b class="brand">${ICON.logo}Domche</b></div><p class="hint" style="padding-top:40px" role="status">…</p></div>`;return;
    case "guest-code":root.innerHTML=renderGuestCode();document.title="Domche";break;
    case "guest-details":root.innerHTML=renderGuestDetails(b);document.title="Domche";break;
    case "guest":{const p=store.property(b.propertyId);root.innerHTML=renderGuestPage(p,b,false);afterGuestPage(p);document.title=contentFor(p,state.lang).c.name+" · Domche";break}
    case "preview":{const p=store.property(state.pid);root.innerHTML=renderGuestPage(p,null,true);afterGuestPage(p);document.title=H("preview")+" · "+p.name;if(state.editorOpen)toggleEditor(true);break}
    case "owner-login":root.innerHTML=renderOwnerLogin();document.title=H("loginH")+" · Domche";break;
    case "owner":root.innerHTML=renderOwner();document.title=H("titleDash")+" · Domche";afterOwner();break;
    default:state.view="landing";root.innerHTML=renderLanding();document.title="Domche";
  }
  saveSession();
  motion.afterRender();
}
function afterOwner(){
  const m=document.getElementById("o-msgs");if(m)m.scrollTop=m.scrollHeight;
  const t=document.getElementById("ctrack");if(t&&!t.dataset.wired){t.dataset.wired="1";
    t.addEventListener("scroll",()=>{clearTimeout(t._st);t._st=setTimeout(carouselSync,80)},{passive:true});
    t.addEventListener("keydown",e=>{if(e.target!==t)return;const rtl=getComputedStyle(t).direction==="rtl";
      if(e.key==="ArrowRight"){e.preventDefault();carouselStep(rtl?-1:1)}else if(e.key==="ArrowLeft"){e.preventDefault();carouselStep(rtl?1:-1)}});
    carouselSync()}
}
function carouselStride(t){
  const c=t.children[0];if(!c)return 1;
  return c.getBoundingClientRect().width+(parseFloat(getComputedStyle(t).columnGap)||0);
}
function carouselSync(){
  const t=document.getElementById("ctrack"),pos=document.getElementById("cpos");if(!t)return;
  const n=store.propertiesOf().length,x=Math.abs(t.scrollLeft),max=t.scrollWidth-t.clientWidth;
  const atEnd=max-x<4,atStart=x<4;
  const i=Math.min(Math.round(x/carouselStride(t)),Math.max(n-1,0));
  if(pos)pos.textContent=n?H("slideOf",{i:i+1,n}):"";
  document.querySelectorAll("[data-action=c-prev]").forEach(b=>b.disabled=atStart);
  document.querySelectorAll("[data-action=c-next]").forEach(b=>b.disabled=atEnd);
}
function carouselStep(dir){
  const t=document.getElementById("ctrack");if(!t)return;
  const rtl=getComputedStyle(t).direction==="rtl";
  t.scrollBy({left:dir*(rtl?-1:1)*carouselStride(t),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
}

function rerenderOwnerTop(){const t=document.getElementById("otop");if(t)t.outerHTML=renderOwnerTop()}
function rerenderOwnerTab(){
  const p=store.property(ostate.pid);if(!p)return;
  const tabs=document.getElementById("otabs");
  if(tabs)tabs.innerHTML=tabsHtml(p);
}

/* ---------- entering a role ---------- */
async function enterOwner(session,patch){
  state.ownerEmail=session.user.email;
  await store.loadOwner();
  lastNotifAt=store.notificationsOf()[0]?.at||"";
  store.subscribeOwner(onOwnerChange);
  Object.assign(ostate,{linkSent:null,busy:false},patch||{});
  if(state.view!=="preview")state.view="owner";
  render();
}
async function enterGuest(bid){
  await store.loadGuest(bid);
  state.bookingId=bid;
  store.subscribeGuest(bid,()=>refreshGuestChat());
  go(store.booking(bid).status==="registered"?"guest":"guest-details",{codeErr:false,code:""});
}

function onOwnerChange(kind,n){
  if(kind==="notification"&&n){
    const text=notifText(n);
    toast(text);
    if("Notification" in window&&Notification.permission==="granted"){try{new Notification("Domche",{body:text,tag:n.id})}catch(_){}}
  }
  if(state.view!=="owner")return;
  rerenderOwnerTop();
  if(ostate.view==="list"){render();return}
  if(ostate.view==="property"){
    rerenderOwnerTab();
    if(ostate.tab==="chat")refreshOwnerChat();
    if(ostate.tab==="bookings"){const l=document.getElementById("bk-list");if(l)l.innerHTML=bookingRows(store.property(ostate.pid))}
  }
}

/* ---------- clicks ---------- */
document.addEventListener("click",async e=>{
  if(state.view==="preview"&&editorClick(e,t=>{store.updateProperty(state.pid,{theme:t}).catch(fail)})){state.editorOpen=!ed.hidden;return}
  const a=e.target.closest("[data-action]");
  if(ostate.bellOpen&&!e.target.closest(".bellwrap")){ostate.bellOpen=false;rerenderOwnerTop()}
  if(!a)return;
  const d=a.dataset;
  try{
  switch(d.action){
    case "choose-guest":go("guest-code",{code:"",codeErr:false});break;
    case "choose-owner":{
      if(store.owner()){goOwner({view:"list"});break}
      const s=await store.hostSession();
      if(s){go("loading");await enterOwner(s,{view:"list"})}else go("owner-login");
      break;
    }
    case "back-landing":go("landing");break;
    case "leave":store.unsubscribe();go("landing",{bookingId:null});break;
    case "copy":{
      const p=store.property(state.view==="preview"?state.pid:store.booking(state.bookingId).propertyId);
      copyText(p.info[d.copy],a,L("copied"),L("copyFail"),L("copy"),document.getElementById("v-"+d.copy));break;
    }
    case "reveal-door":{
      const msg=document.getElementById("reveal-msg");
      if(state.view==="preview"){a.textContent=store.property(state.pid).secret.doorCode||"—";break}
      a.disabled=true;
      const code=await store.doorCodeFor(state.bookingId);
      if(code){a.textContent=code;a.disabled=false}else{a.hidden=true;msg.textContent=L("codeLater")}
      break;
    }
    case "back-dash":state.editorOpen=false;goOwner({view:"property",pid:state.pid});break;

    case "o-login-again":ostate.linkSent=null;render();break;
    case "o-logout":await store.signOutHost();go("landing",{ownerEmail:null});break;
    case "o-bell":
      ostate.bellOpen=!ostate.bellOpen;rerenderOwnerTop();
      if(ostate.bellOpen)store.markNotifsRead();
      break;
    case "o-perm":
      if("Notification" in window)Notification.requestPermission().then(()=>{ostate.bellOpen=true;rerenderOwnerTop()});
      break;
    case "o-notif":if(store.property(d.pid))goOwner({view:"property",pid:d.pid,tab:d.bid?"chat":"overview",thread:d.bid||null});break;
    case "o-list":goOwner({view:"list"});break;
    case "o-add":goOwner({view:"add"});break;
    case "o-plans":goOwner({view:"plans"});break;
    case "o-upgrade":a.disabled=true;try{await store.requestUpgrade();toast(H("upgradeSent"))}finally{render()}break;
    case "o-cover-remove":a.disabled=true;try{await store.removeCover(ostate.pid)}finally{render()}break;
    case "c-prev":case "c-next":carouselStep(d.action==="c-next"?1:-1);break;
    case "o-open":goOwner({view:"property",pid:d.pid,tab:"overview",newRes:null,noteEdit:null,contentLang:null,ai:null});break;
    case "o-tab":
      if((d.tab==="theme")&&!store.isPro()){goOwner({view:"plans"});break}
      if(d.tab==="theme"){state.editorOpen=true;go("preview",{pid:ostate.pid});break}
      goOwner({tab:d.tab,newRes:null,noteEdit:null});break;
    case "o-preview":state.editorOpen=false;go("preview",{pid:ostate.pid});break;
    case "o-copy":copyText(d.text,a,H("copied"),H("copyManual"),a.textContent);break;
    case "o-thread":ostate.thread=d.bid;render();break;
    case "o-suggest":{
      if(!ostate.thread||ostate.suggesting)break;
      const bid=ostate.thread;ostate.suggesting=true;a.disabled=true;a.textContent=H("sug_busy");
      try{
        const {reply}=await store.aiFill({mode:"reply",bookingId:bid});
        const ta=document.getElementById("o-chat-in");
        if(ta&&ostate.thread===bid&&reply){ta.value=reply;ta.style.height="auto";ta.style.height=Math.min(ta.scrollHeight,240)+"px";ta.focus()}
      }catch(x){toast(H(x.message==="not_configured"?"ai_errSetup":"ai_errFail"))}
      finally{ostate.suggesting=false;const btn=document.querySelector('[data-action="o-suggest"]');if(btn){btn.disabled=false;btn.textContent=H("sug_btn")}}
      break;
    }
    case "o-print-card":printQrCard(store.property(ostate.pid));break;
    case "o-ai-discard":if(ostate.ai)ostate.ai.draft=null;render();break;
    case "o-ai-translate":{
      const p=store.property(ostate.pid),cl=ostate.contentLang&&p.content[ostate.contentLang]?ostate.contentLang:p.defaultLang;
      if(!confirm(H("ai_trConfirm")))break;
      const ai=ostate.ai={pid:p.id,lang:cl,busy:true,translating:true,err:"",draft:null};render();
      try{
        const to=LANGS.map(l=>l[0]).filter(l=>l!==cl);
        const r=await store.aiFill({mode:"translate",from:cl,to,content:p.content[cl]||{}});
        await store.editProperty(p.id,q=>{for(const l in r.content)q.content[l]={...(q.content[l]||{}),...r.content[l]}});
        toast(H(r.failed?.length?"ai_trSome":"ai_trDone",{n:Object.keys(r.content).length}));
      }catch(x){toast(H(x.message==="not_configured"?"ai_errSetup":"ai_errFail"))}
      finally{ai.busy=false;ai.translating=false;render()}
      break;
    }
    case "o-note-edit":ostate.noteEdit=d.id;render();break;
    case "o-note-cancel":ostate.noteEdit=null;render();break;
    case "o-note-del":
      if(confirm(H("confirmDel"))){await store.editProperty(ostate.pid,p=>{p.notes=p.notes.filter(n=>n.id!==d.id)});if(ostate.noteEdit===d.id)ostate.noteEdit=null;render()}
      break;
  }
  }catch(err){fail(err)}
});

/* ---------- inputs ---------- */
document.addEventListener("input",e=>{if(state.view==="preview")editorInput(e)});
document.addEventListener("change",async e=>{
  const t=e.target;
  try{
    if(t.id==="lang-sel"){
      state.lang=t.value;try{localStorage.setItem("tapstay-lang",t.value)}catch(_){}
      if(!ed.hidden)renderEditor();
      render();document.getElementById("lang-sel")?.focus();
      if(store.owner())store.setOwnerPref("lang",t.value).catch(()=>{});
      return;
    }
    if(t.dataset.sec){const k=t.dataset.sec,v=t.checked;await store.editProperty(ostate.pid,p=>{p.sections[k]=v});return}
    if(t.id==="o-content-lang"){ostate.contentLang=t.value;ostate.flash="";render();return}
    if(t.id==="o-email-pref"){await store.setOwnerPref("email",t.checked);return}
  }catch(err){fail(err)}
});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){if(!ed.hidden){toggleEditor(false);state.editorOpen=false}else if(ostate.bellOpen){ostate.bellOpen=false;rerenderOwnerTop()}}
  if(e.key==="Enter"&&!e.shiftKey&&(e.target.id==="chat-in"||e.target.id==="o-chat-in")){e.preventDefault();e.target.form.requestSubmit()}
});

/* ---------- forms ---------- */
document.addEventListener("submit",async e=>{
  const f=e.target,v=n=>(f.elements[n]?.value||"").trim();
  e.preventDefault();
  const btn=f.querySelector("button:not([type=button])");
  if(btn?.disabled)return;
  try{
  switch(f.id){
    case "f-code":{
      if(btn)btn.disabled=true;
      let bid;
      try{bid=await store.claimBooking(v("code"))}catch(err){
        if(err.message==="too_many_attempts"){state.code=v("code");state.codeErr="locked";render();return}
        throw err;
      }
      if(!bid){state.code=v("code");state.codeErr=true;render();document.getElementById("code-in").focus();return}
      await enterGuest(bid);return;
    }
    case "f-details":
      if(btn)btn.disabled=true;
      await store.registerGuest(state.bookingId,{name:v("name"),email:v("email"),phone:v("phone"),guests:Math.max(1,Math.min(20,parseInt(v("guests"),10)||1))});
      go("guest");return;
    case "f-chat":{
      const ta=f.querySelector("textarea"),txt=ta.value.trim();if(!txt)return;
      ta.value="";await store.sendMessage(state.bookingId,"guest",txt);refreshGuestChat();return;
    }
    case "o-login":{
      ostate.busy=true;const email=v("email"),name=v("name");render();
      try{await store.sendLoginLink(email,name);ostate.linkSent=email}finally{ostate.busy=false;render()}
      return;
    }
    case "o-cover-form":{
      const file=f.elements.photo.files[0],err=document.getElementById("cover-err");
      const okType=["image/jpeg","image/png","image/webp"].includes(file?.type);
      if(!file||!okType||file.size>10*1024*1024){err.textContent=H(!file?"pickFile":!okType?"coverBad":"tooBig");err.hidden=false;return}
      ostate.busy=true;if(btn){btn.disabled=true;btn.textContent=H("uploading")}
      let bad=false;
      try{await store.uploadCover(ostate.pid,file)}catch(x){if(x.message!=="bad_type")throw x;bad=true}
      finally{ostate.busy=false;render()}
      if(bad){const e2=document.getElementById("cover-err");if(e2){e2.textContent=H("coverBad");e2.hidden=false}}
      return;
    }
    case "o-add-form":{
      const data={name:v("name"),address:v("address"),legalName:v("legalName"),lang:v("lang")};
      ostate.checking=true;render();
      try{const p=await store.createProperty(data);goOwner({view:"property",pid:p.id,tab:"overview"})}
      catch(x){if(x.message==="plan_limit"){ostate.checking=false;goOwner({view:"plans"});toast(H("limitReached"));return}throw x}
      finally{ostate.checking=false;if(ostate.view==="add")render()}
      return;
    }
    case "o-doc-form":{
      const file=f.elements.doc.files[0],err=document.getElementById("doc-err");
      const okType=["application/pdf","image/jpeg","image/png"].includes(file?.type);
      if(!file||!okType||file.size>10*1024*1024){err.textContent=H(!file?"pickFile":!okType?"onlyTypes":"tooBig");err.hidden=false;return}
      ostate.busy=true;if(btn){btn.disabled=true;btn.textContent=H("uploading")}
      try{await store.uploadOwnershipDoc(ostate.pid,file)}finally{ostate.busy=false;render()}
      return;
    }
    case "o-airbnb-form":{
      const url=v("url"),err=document.getElementById("air-err");
      if(url&&!/^https:\/\/([a-z]+\.)?airbnb\.[a-z.]{2,10}\/rooms\/\d+/i.test(url)){err.textContent=H("airbnbFormat");err.hidden=false;return}
      await store.updateProperty(ostate.pid,{airbnb:{listingUrl:url,status:url?"linked_unconfirmed":"none"}});render();return;
    }
    case "o-booking-form":{
      const ci=v("checkIn"),co=v("checkOut"),err=document.getElementById("bk-err");
      if(!ci||!co||co<=ci){err.textContent=H("dateOrder");err.hidden=false;return}
      if(btn)btn.disabled=true;
      ostate.newRes=await store.createBooking(ostate.pid,{checkIn:ci,checkOut:co,label:v("label")});render();return;
    }
    case "o-chat-form":{
      const ta=f.querySelector("textarea"),txt=ta.value.trim();if(!txt||!ostate.thread)return;
      ta.value="";await store.sendMessage(ostate.thread,"owner",txt);refreshOwnerChat();document.getElementById("o-chat-in")?.focus();return;
    }
    case "o-note-form":{
      const title=v("title"),body=f.elements.body.value.trim();if(!title||!body)return;
      await store.editProperty(ostate.pid,p=>{
        if(ostate.noteEdit){const n=p.notes.find(x=>x.id===ostate.noteEdit);if(n)Object.assign(n,{title,body})}
        else p.notes.push({id:crypto.randomUUID(),title,body});
      });
      ostate.noteEdit=null;render();return;
    }
    case "o-info-form":{
      const p0=store.property(ostate.pid),cl=ostate.contentLang&&p0.content[ostate.contentLang]?ostate.contentLang:p0.defaultLang;
      await store.editProperty(ostate.pid,p=>{
        Object.assign(p.info,{hostName:v("hostName"),phone:v("phone"),wa:digits(v("wa")),ssid:v("ssid"),pass:f.elements.pass.value,checkIn:v("checkIn"),checkOut:v("checkOut"),reminders:f.elements.reminders.checked});
        p.secret.doorCode=v("doorCode");
        const guide={};for(const k in GUIDE)guide[k]=GUIDE[k][1](f.elements[k].value);
        p.content[cl]={...(p.content[cl]||{}),name:v("name"),place:v("place"),greet:f.elements.greet.value.trim(),parkV:v("parkV"),...guide};
        if(cl===p.defaultLang)p.name=v("name");
      });
      if(ostate.ai)ostate.ai.draft=null;
      ostate.flash="saved";render();return;
    }
    case "o-ai-form":{
      const p=store.property(ostate.pid),cl=ostate.contentLang&&p.content[ostate.contentLang]?ostate.contentLang:p.defaultLang;
      const text=f.elements.text.value.trim(),file=f.elements.file.files[0];
      const ai=ostate.ai={pid:p.id,lang:cl,text,busy:false,err:"",draft:null};
      const bad=file&&(!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024);
      if(bad||(!text&&!file)){ai.err=bad?"ai_errFile":"ai_errEmpty";render();return}
      ai.busy=true;render();
      try{
        const body={mode:"extract",lang:cl,text};
        if(file)body.file={type:file.type,data:await fileBase64(file)};
        ai.draft=await store.aiFill(body);ostate.flash="";
      }catch(x){ai.err=x.message==="not_configured"?"ai_errSetup":x.message==="refused"?"ai_errRefused":"ai_errFail"}
      finally{ai.busy=false;render()}
      if(ai.draft)document.getElementById("o-info-form")?.scrollIntoView({behavior:"smooth",block:"start"});
      return;
    }
  }
  }catch(err){if(btn)btn.disabled=false;fail(err)}
});

/* ---------- boot ---------- */
async function boot(){
  if(!backendReady){
    root.innerHTML=`<div class="wrap"><div class="gtop"><b class="brand">${ICON.logo}Domche</b></div><main class="landing"><h1>Backend not configured</h1><p class="place">Add your Supabase project URL and anon key to <code>js/config.js</code>. See README.md.</p></main></div>`;
    return;
  }
  render();
  const saved=loadSession();
  if(saved)Object.assign(ostate,saved.o||{});
  const fromLoginLink=/access_token|error_description/.test(location.hash)||new URLSearchParams(location.search).has("code");
  const linkCode=new URLSearchParams(location.search).get("b");
  const toCode=new URLSearchParams(location.search).has("guest"); // from the printed QR card
  if(fromLoginLink||linkCode||toCode)history.replaceState(null,"",baseUrl());

  try{
    if(linkCode){
      let bid;
      try{bid=await store.claimBooking(linkCode)}catch(err){
        if(err.message==="too_many_attempts"){go("guest-code",{code:"",codeErr:"locked"});return}
        throw err;
      }
      if(bid){await enterGuest(bid);return}
      go("guest-code",{code:linkCode,codeErr:true});return;
    }
    const host=await store.hostSession();
    if(host&&(fromLoginLink||["owner","preview","owner-login"].includes(saved?.view))){
      if(saved?.view==="preview")Object.assign(state,{view:"preview",pid:saved.pid});
      await enterOwner(host,fromLoginLink||saved?.view==="owner-login"?{view:"list"}:{});return;
    }
    if(saved?.bookingId&&(saved.view==="guest"||saved.view==="guest-details")){await enterGuest(saved.bookingId);return}
  }catch(err){console.warn("Could not restore session:",err.message);state.bookingId=null}
  if(state.view==="loading")go(toCode?"guest-code":saved?.view==="owner-login"?"owner-login":"landing",toCode?{code:"",codeErr:false}:undefined);
}
sbHost?.auth.onAuthStateChange((event,s)=>{
  if(event==="SIGNED_IN"&&s&&!s.user.is_anonymous&&state.view==="owner-login")enterOwner(s,{view:"list"}).catch(fail);
});
boot();
