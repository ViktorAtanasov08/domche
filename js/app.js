let state={view:"landing",lang:detectLang(),bookingId:null,ownerEmail:null,pid:null,code:"",codeErr:false,editorOpen:false};
let ostate={view:"list",pid:null,tab:"overview",thread:null,bellOpen:false,checking:false,newRes:null,noteEdit:null,flash:"",contentLang:null};
let lastNotifAt="";
const root=document.getElementById("root");

function saveSession(){
  try{sessionStorage.setItem("lepni-session",JSON.stringify({view:state.view,bookingId:state.bookingId,ownerEmail:state.ownerEmail,pid:state.pid,o:{view:ostate.view,pid:ostate.pid,tab:ostate.tab,thread:ostate.thread}}))}catch(_){}
}
function loadSession(){
  try{const s=JSON.parse(sessionStorage.getItem("lepni-session")||"null");if(!s)return;
    Object.assign(state,{view:s.view,bookingId:s.bookingId,ownerEmail:s.ownerEmail,pid:s.pid});Object.assign(ostate,s.o||{})}catch(_){}
}
function go(view,extra){Object.assign(state,{view},extra||{});render();window.scrollTo(0,0)}
function goOwner(patch){Object.assign(ostate,{bellOpen:false,flash:""},patch);state.view="owner";render();window.scrollTo(0,0)}

function render(){
  const ownerSide=state.view==="owner"||state.view==="owner-login";
  const b=state.bookingId&&store.booking(state.bookingId);
  if((state.view==="guest"||state.view==="guest-details")&&!b) state.view="landing";
  if(state.view==="guest-details"&&b.status==="registered") state.view="guest";
  if(state.view==="guest"&&b.status!=="registered") state.view="guest-details";
  if((state.view==="owner"||state.view==="preview")&&!store.owner(state.ownerEmail)) state.view="owner-login";
  if(state.view==="preview"&&store.property(state.pid)?.ownerEmail!==state.ownerEmail) state.view="owner";

  document.documentElement.lang=ownerSide?"bg":state.lang;
  document.documentElement.dir=!ownerSide&&RTL.has(state.lang)?"rtl":"ltr";
  document.body.className=ownerSide?"owner":"";
  if(state.view!=="preview"&&!ed.hidden) toggleEditor(false);
  if(state.view!=="guest"&&state.view!=="preview"){theme=structuredClone(DEFAULT_THEME);applyTheme()}

  switch(state.view){
    case "guest-code":root.innerHTML=renderGuestCode();document.title="lepni.me";break;
    case "guest-details":root.innerHTML=renderGuestDetails(b);document.title="lepni.me";break;
    case "guest":{const p=store.property(b.propertyId);root.innerHTML=renderGuestPage(p,b,false);afterGuestPage(p);document.title=contentFor(p,state.lang).c.name+" · lepni.me";break}
    case "preview":{const p=store.property(state.pid);root.innerHTML=renderGuestPage(p,null,true);afterGuestPage(p);document.title="Преглед · "+p.name;if(state.editorOpen)toggleEditor(true);break}
    case "owner-login":root.innerHTML=renderOwnerLogin();document.title="Вход за домакини · lepni.me";break;
    case "owner":root.innerHTML=renderOwner();document.title="Табло · lepni.me";afterOwner();break;
    default:state.view="landing";root.innerHTML=renderLanding();document.title="lepni.me";
  }
  saveSession();
}
function afterOwner(){const m=document.getElementById("o-msgs");if(m)m.scrollTop=m.scrollHeight}

function rerenderOwnerTop(){const t=document.getElementById("otop");if(t)t.outerHTML=renderOwnerTop()}
function rerenderOwnerTab(){
  const p=store.property(ostate.pid);if(!p)return;
  const tabs=document.getElementById("otabs");
  if(tabs){const u=store.unreadForProperty(p.id);tabs.innerHTML=OTABS.map(([k,l])=>`<button role="tab" aria-selected="${ostate.tab===k}" data-action="o-tab" data-tab="${k}">${l}${k==="chat"&&u?` <span class="dot">${u}</span>`:""}</button>`).join("")}
}

/* ---------- clicks ---------- */
document.addEventListener("click",e=>{
  if(state.view==="preview"&&editorClick(e,t=>{store.updateProperty(state.pid,{theme:t})})){state.editorOpen=!ed.hidden;return}
  const a=e.target.closest("[data-action]");
  if(ostate.bellOpen&&!e.target.closest(".bellwrap")){ostate.bellOpen=false;rerenderOwnerTop()}
  if(!a)return;
  const d=a.dataset;
  switch(d.action){
    case "choose-guest":go("guest-code",{code:"",codeErr:false});break;
    case "choose-owner":state.ownerEmail&&store.owner(state.ownerEmail)?goOwner({view:"list"}):go("owner-login");break;
    case "back-landing":go("landing");break;
    case "leave":go("landing",{bookingId:null});break;
    case "copy":{
      const p=store.property(state.view==="preview"?state.pid:store.booking(state.bookingId).propertyId);
      copyText(p.info[d.copy],a,L("copied"),L("copyFail"),L("copy"),document.getElementById("v-"+d.copy));break;
    }
    case "reveal-door":{
      const msg=document.getElementById("reveal-msg");
      if(state.view==="preview"){a.textContent=store.property(state.pid).secret.doorCode||"—";break}
      a.disabled=true;
      store.doorCodeFor(state.bookingId).then(code=>{if(code){a.textContent=code;a.disabled=false}else{a.hidden=true;msg.textContent=L("codeLater")}});
      break;
    }
    case "back-dash":state.editorOpen=false;goOwner({view:"property",pid:state.pid});break;

    case "o-logout":go("landing",{ownerEmail:null});break;
    case "o-bell":
      ostate.bellOpen=!ostate.bellOpen;rerenderOwnerTop();
      if(ostate.bellOpen)store.markNotifsRead(state.ownerEmail);
      break;
    case "o-perm":
      if("Notification" in window)Notification.requestPermission().then(()=>{ostate.bellOpen=true;rerenderOwnerTop()});
      break;
    case "o-notif":if(store.property(d.pid))goOwner({view:"property",pid:d.pid,tab:d.bid?"chat":"overview",thread:d.bid||null});break;
    case "o-list":goOwner({view:"list"});break;
    case "o-add":goOwner({view:"add"});break;
    case "o-open":goOwner({view:"property",pid:d.pid,tab:"overview",newRes:null,noteEdit:null,contentLang:null});break;
    case "o-tab":
      if(d.tab==="theme"){state.editorOpen=true;go("preview",{pid:ostate.pid});break}
      goOwner({tab:d.tab,newRes:null,noteEdit:null});break;
    case "o-preview":state.editorOpen=false;go("preview",{pid:ostate.pid});break;
    case "o-approve-doc":store.editProperty(ostate.pid,p=>{p.verification.ownership="approved";p.verification.reviewedAt=new Date().toISOString()});render();break;
    case "o-copy":copyText(d.text,a,"Копирано","Маркирайте и копирайте ръчно",a.textContent);break;
    case "o-thread":ostate.thread=d.bid;render();break;
    case "o-note-edit":ostate.noteEdit=d.id;render();break;
    case "o-note-cancel":ostate.noteEdit=null;render();break;
    case "o-note-del":
      if(confirm("Да изтрия ли тази бележка?")){store.editProperty(ostate.pid,p=>{p.notes=p.notes.filter(n=>n.id!==d.id)});if(ostate.noteEdit===d.id)ostate.noteEdit=null;render()}
      break;
    case "o-plan":store.updateProperty(ostate.pid,{plan:d.plan});render();break;
  }
});

/* ---------- inputs ---------- */
document.addEventListener("input",e=>{if(state.view==="preview")editorInput(e)});
document.addEventListener("change",e=>{
  const t=e.target;
  if(t.id==="lang-sel"){state.lang=t.value;try{localStorage.setItem("lepni-lang",t.value)}catch(_){}render();document.getElementById("lang-sel")?.focus();return}
  if(t.dataset.sec){const k=t.dataset.sec,v=t.checked;store.editProperty(ostate.pid,p=>{p.sections[k]=v});return}
  if(t.id==="o-content-lang"){ostate.contentLang=t.value;ostate.flash="";render();return}
  if(t.id==="o-email-pref"){store.setOwnerPref(state.ownerEmail,"email",t.checked);return}
});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){if(!ed.hidden){toggleEditor(false);state.editorOpen=false}else if(ostate.bellOpen){ostate.bellOpen=false;rerenderOwnerTop()}}
  if(e.key==="Enter"&&!e.shiftKey&&(e.target.id==="chat-in"||e.target.id==="o-chat-in")){e.preventDefault();e.target.form.requestSubmit()}
});

/* ---------- forms ---------- */
document.addEventListener("submit",async e=>{
  const f=e.target,v=n=>(f.elements[n]?.value||"").trim();
  e.preventDefault();
  switch(f.id){
    case "f-code":{
      const b=store.bookingByCode(v("code"));
      if(!b){state.code=v("code");state.codeErr=true;render();document.getElementById("code-in").focus();return}
      go(b.status==="registered"?"guest":"guest-details",{bookingId:b.id,codeErr:false,code:""});return;
    }
    case "f-details":
      store.registerGuest(state.bookingId,{name:v("name"),email:v("email"),phone:v("phone"),guests:Math.max(1,Math.min(20,parseInt(v("guests"),10)||1))});
      go("guest");return;
    case "f-chat":{
      const txt=v("chat-in")||f.querySelector("textarea").value.trim();if(!txt)return;
      store.sendMessage(state.bookingId,"guest",txt);f.reset();refreshGuestChat();return;
    }
    case "o-login":{
      const o=store.upsertOwner(v("email"),v("name"));
      state.ownerEmail=o.email;lastNotifAt=store.notificationsOf(o.email)[0]?.at||"";
      goOwner({view:"list",pid:null});return;
    }
    case "o-add-form":{
      const data={name:v("name"),address:v("address"),legalName:v("legalName"),lang:v("lang")};
      ostate.checking=true;render();
      const verification=await store.checkPublicRecords(data.address,data.legalName);
      const p=store.createProperty({ownerEmail:state.ownerEmail,...data,verification});
      ostate.checking=false;goOwner({view:"property",pid:p.id,tab:"overview"});return;
    }
    case "o-doc-form":{
      const file=f.elements.doc.files[0],err=document.getElementById("doc-err");
      const okType=["application/pdf","image/jpeg","image/png"].includes(file?.type);
      if(!file||!okType||file.size>10*1024*1024){err.textContent=!file?"Изберете файл.":!okType?"Позволени са само PDF, JPG и PNG.":"Файлът е по-голям от 10 MB.";err.hidden=false;return}
      store.editProperty(ostate.pid,p=>{p.verification={...p.verification,ownership:"pending_review",doc:{name:file.name,size:file.size,uploadedAt:new Date().toISOString()}}});
      render();return;
    }
    case "o-airbnb-form":{
      const url=v("url"),err=document.getElementById("air-err");
      if(url&&!/^https:\/\/([a-z]+\.)?airbnb\.[a-z.]{2,10}\/rooms\/\d+/i.test(url)){err.textContent="Поставете линк от вида https://www.airbnb.com/rooms/12345678";err.hidden=false;return}
      store.updateProperty(ostate.pid,{airbnb:{listingUrl:url,status:url?"linked_unconfirmed":"none"}});render();return;
    }
    case "o-booking-form":{
      const ci=v("checkIn"),co=v("checkOut"),err=document.getElementById("bk-err");
      if(!ci||!co||co<=ci){err.textContent="Датата на напускане трябва да е след датата на настаняване.";err.hidden=false;return}
      ostate.newRes=store.createBooking(ostate.pid,{checkIn:ci,checkOut:co,label:v("label")});render();return;
    }
    case "o-chat-form":{
      const txt=f.querySelector("textarea").value.trim();if(!txt||!ostate.thread)return;
      store.sendMessage(ostate.thread,"owner",txt);f.reset();refreshOwnerChat();f.querySelector("textarea").focus();return;
    }
    case "o-note-form":{
      const title=v("title"),body=f.elements.body.value.trim();if(!title||!body)return;
      store.editProperty(ostate.pid,p=>{
        if(ostate.noteEdit){const n=p.notes.find(x=>x.id===ostate.noteEdit);if(n)Object.assign(n,{title,body})}
        else p.notes.push({id:uid("n"),title,body});
      });
      ostate.noteEdit=null;render();return;
    }
    case "o-info-form":{
      const p0=store.property(ostate.pid),cl=ostate.contentLang&&p0.content[ostate.contentLang]?ostate.contentLang:p0.defaultLang;
      store.editProperty(ostate.pid,p=>{
        Object.assign(p.info,{hostName:v("hostName"),phone:v("phone"),wa:digits(v("wa")),ssid:v("ssid"),pass:f.elements.pass.value,checkIn:v("checkIn"),checkOut:v("checkOut")});
        p.secret.doorCode=v("doorCode");
        Object.assign(p.content[cl],{name:v("name"),place:v("place"),greet:f.elements.greet.value.trim(),parkV:v("parkV")});
        if(cl===p.defaultLang)p.name=v("name");
      });
      ostate.flash="Запазено";render();return;
    }
  }
});

/* ---------- live updates from other tabs ---------- */
function checkNewNotifs(){
  const fresh=store.notificationsOf(state.ownerEmail).filter(n=>n.at>lastNotifAt);
  if(!fresh.length)return;
  lastNotifAt=fresh[0].at;
  fresh.reverse().forEach(n=>{
    toast(n.text);
    if("Notification" in window&&Notification.permission==="granted"){try{new Notification("lepni.me",{body:n.text,tag:n.id})}catch(_){}}
  });
}
window.addEventListener("storage",e=>{
  if(e.key!==DB_KEY)return;
  store.reload();
  if(state.view==="guest"){refreshGuestChat();return}
  if(state.view!=="owner")return;
  checkNewNotifs();rerenderOwnerTop();
  if(ostate.view==="list"){render();return}
  if(ostate.view==="property"){
    rerenderOwnerTab();
    if(ostate.tab==="chat")refreshOwnerChat();
    if(ostate.tab==="bookings"){const l=document.getElementById("bk-list");if(l)l.innerHTML=bookingRows(store.property(ostate.pid))}
  }
});

/* ---------- boot ---------- */
store.init();
loadSession();
if(state.ownerEmail)lastNotifAt=store.notificationsOf(state.ownerEmail)[0]?.at||"";
const linkCode=new URLSearchParams(location.search).get("b");
if(linkCode){
  const b=store.bookingByCode(linkCode);
  if(b)Object.assign(state,{bookingId:b.id,view:b.status==="registered"?"guest":"guest-details"});
  else Object.assign(state,{view:"guest-code",code:linkCode,codeErr:true});
  history.replaceState(null,"",baseUrl());
}
render();
