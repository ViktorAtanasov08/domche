const OTABS=["overview","bookings","chat","notes","customize","theme"];
const SECTION_KEYS=["wifi","contact","arrive","appl","notes","where","rules","tips","chat"];
const OWN_CLS={matched:"b-ok",approved:"b-ok",pending_review:"b-warn",rejected:"b-bad",mismatch:"b-bad",not_found:"b-warn"};
const fd=iso=>fmtDay(iso,state.lang), fdt=iso=>fmtDateTime(iso,state.lang);

function ownBadge(p){
  const s=p.verification?.ownership,cls=OWN_CLS[s]||"b-mute";
  return `<span class="badge ${cls}">${cls==="b-ok"?ICON.check:""}${HE(OWN_CLS[s]?"own_"+s:"own_none")}</span>`;
}

function notifText(n){
  if(n.kind==="message")return H("n_message",n.params);
  if(n.kind==="registered")return H("n_registered",{...n.params,from:fd(n.params.from),to:fd(n.params.to)});
  return n.text;
}

function tabsHtml(p){
  const u=store.unreadForProperty(p.id);
  return OTABS.map(k=>`<button role="tab" aria-selected="${ostate.tab===k}" data-action="o-tab" data-tab="${k}">${HE("tab_"+k)}${k==="chat"&&u?` <span class="dot">${u}</span>`:""}</button>`).join("");
}

function renderOwnerLogin(){
  return `<div class="oapp narrow"><div class="otop"><span class="obrand">lepni.me <span>${HE("brandHosts")}</span></span><div class="oright">${langPicker()}<button class="obtn sec sm" data-action="back-landing">${HE("back")}</button></div></div>
  <div class="card"><h1>${HE("loginH")}</h1><p class="muted">${HE("loginP")}</p>
    ${ostate.linkSent?`<div class="okbox" role="status"><p><b>${HE("checkMail")}</b></p><p>${HE("linkSentTo",{email:ostate.linkSent})}</p></div>
      <button class="obtn sec sm" data-action="o-login-again">${HE("otherEmail")}</button>`
    :`<form id="o-login" class="ofrm">
      <label>${HE("email")}<input class="oin" type="email" name="email" required autocomplete="email"></label>
      <label>${HE("name")} <span class="muted small">${HE("firstOnly")}</span><input class="oin" name="name" maxlength="80" autocomplete="name"></label>
      <button class="obtn"${ostate.busy?" disabled":""}>${HE(ostate.busy?"sending":"sendLink")}</button>
    </form>
    <p class="muted small">${HE("noPassword")}</p>`}</div></div>`;
}

function renderOwnerTop(){
  const email=state.ownerEmail,list=store.notificationsOf(),n=list.filter(x=>!x.read).length;
  const perm="Notification" in window?Notification.permission:"unsupported";
  const owner=store.owner();
  const panel=ostate.bellOpen?`<div class="npanel" role="region" aria-label="${HE("notifs")}">
      <div><b>${HE("notifs")}</b></div>
      ${list.length?list.slice(0,20).map(x=>`<button class="nitem${x.read?"":" unread"}" data-action="o-notif" data-pid="${esc(x.pid)}" data-bid="${esc(x.bid||"")}"><span>${esc(notifText(x))}</span><span class="muted small">${esc(fdt(x.at))}${x.email?" · "+HE("alsoEmail"):""}</span></button>`).join(""):`<p class="muted">${HE("noNotifs")}</p>`}
      <div class="nfoot">
        <div class="row-gap"><span>${HE("browserNotifs",{s:H("perm_"+perm)})}</span>${perm==="default"?`<button class="obtn sec sm" data-action="o-perm">${HE("allow")}</button>`:""}</div>
        <label class="chk"><input type="checkbox" id="o-email-pref"${owner?.prefs?.email?" checked":""}> ${HE("emailTo",{email})}</label>
        <p class="muted small">${HE("emailNote")}</p>
      </div></div>`:"";
  return `<div class="otop" id="otop"><button class="obrand" data-action="o-list">lepni.me <span>${HE("brandHost")}</span></button>
    <div class="oright">${langPicker()}<div class="bellwrap"><button class="obtn sec sm bell" data-action="o-bell" aria-expanded="${ostate.bellOpen}" aria-label="${HE("notifs")}${n?", "+HE("newCount",{n}):""}">${ICON.bell}${n?`<span class="dot">${n}</span>`:""}</button>${panel}</div>
    <span class="muted small hide-sm">${esc(email)}</span><button class="obtn sec sm" data-action="o-logout">${HE("logout")}</button></div></div>`;
}

function renderOwner(){
  let body="";
  if(ostate.view==="add") body=renderAddProperty();
  else if(ostate.view==="property"&&store.property(ostate.pid)) body=renderPropertyView(store.property(ostate.pid));
  else {ostate.view="list";body=renderPropertyList()}
  return `<div class="oapp">${renderOwnerTop()}${body}</div>`;
}

function renderPropertyList(){
  const props=store.propertiesOf();
  return `<div class="ch"><h1>${HE("myProps")}</h1><span class="muted">${HE("propCount",{n:props.length})}</span></div>
  <div class="grid">${props.map(p=>{
    const nb=store.bookingsOf(p.id).length,u=store.unreadForProperty(p.id);
    return `<button class="pcard" data-action="o-open" data-pid="${esc(p.id)}"><b>${esc(p.name)}</b><span class="muted">${esc(p.address)}</span>${ownBadge(p)}
      <span class="muted small">${HE("bookingsCount",{n:nb})} · ${HE("plan",{p:p.plan==="basic"?"Basic":"Pro"})}${u?` · <b class="ucount">${HE("unread",{n:u})}</b>`:""}</span></button>`;
  }).join("")}
  <button class="pcard add" data-action="o-add"><b>${HE("addProp")}</b><span class="muted">${HE("addPropSub")}</span></button></div>`;
}

function renderAddProperty(){
  return `<div><button class="obtn sec sm" data-action="o-list">${HE("allProps")}</button></div>
  <div class="card" style="max-width:640px"><h1>${HE("addH")}</h1>
    <p class="muted">${HE("addP")}</p>
    <form id="o-add-form" class="ofrm">
      <label>${HE("listingName")}<input class="oin" name="name" required maxlength="80" placeholder="${HE("listingPh")}"></label>
      <label>${HE("address")}<input class="oin" name="address" required maxlength="160" autocomplete="street-address"></label>
      <label>${HE("legalName")}<input class="oin" name="legalName" required maxlength="120" autocomplete="name"><span class="muted small" style="font-weight:400">${HE("legalHint")}</span></label>
      <label>${HE("contentLang")}<select class="oin" name="lang">${LANGS.map(([c,n])=>`<option value="${c}"${c===state.lang?" selected":""}>${esc(n)}</option>`).join("")}</select></label>
      <button class="obtn"${ostate.checking?" disabled":""}>${HE(ostate.checking?"checking":"checkAdd")}</button>
    </form>
    <details><summary>${HE("demoAddr")}</summary><ul>${PUBLIC_RECORDS.map(r=>`<li>${esc(r.address)} — ${esc(r.owner)}</li>`).join("")}<li>${HE("demoOther")}</li></ul></details>
  </div>`;
}

function renderPropertyView(p){
  return `<div><button class="obtn sec sm" data-action="o-list">${HE("allProps")}</button></div>
  <div class="phead"><div><h1>${esc(p.name)}</h1><p class="muted">${esc(p.address)}</p></div><div class="row-gap">${ownBadge(p)}<button class="obtn sec" data-action="o-preview">${HE("viewAsGuest")}</button></div></div>
  <div class="tabs" role="tablist" id="otabs">${tabsHtml(p)}</div>
  <div id="otab">${renderTab(p)}</div>`;
}

function renderTab(p){
  switch(ostate.tab){
    case "bookings":return tabBookings(p);
    case "chat":return tabChat(p);
    case "notes":return tabNotes(p);
    case "customize":return tabCustomize(p);
    default:return tabOverview(p);
  }
}

/* ---------- overview ---------- */
function docForm(){
  return `<form id="o-doc-form" class="ofrm">
    <label>${HE("docLabel")}<input class="oin" type="file" name="doc" accept="application/pdf,image/jpeg,image/png" required></label>
    <p class="muted small">${HE("docHint")}</p>
    <p class="err" id="doc-err" hidden></p>
    <button class="obtn"${ostate.busy?" disabled":""}>${HE(ostate.busy?"uploading":"sendReview")}</button>
    <p class="muted small">${HE("docSafe")}</p></form>`;
}
function tabOverview(p){
  const v=p.verification||{};let body;
  switch(v.ownership){
    case "matched":body=`<p>${HE("v_matched",null,{name:`<b>${esc(p.legalName)}</b>`})}</p><p class="muted small">${HE("checkedSource",{date:fdt(v.checkedAt),src:v.source})}</p>`;break;
    case "approved":body=`<p>${HE("v_approved")}</p><p class="muted small">${esc(v.doc?.name||"")} · ${HE("approvedOn",{date:fdt(v.reviewedAt)})}</p>`;break;
    case "pending_review":body=`<p>${HE("v_pending",null,{doc:`<b>${esc(v.doc?.name||H("theDoc"))}</b>`})}</p><p class="muted small">${HE("uploadedOn",{date:fdt(v.doc?.uploadedAt)})}</p>`;break;
    case "rejected":body=`<p>${HE("v_rejected")}</p>${docForm()}`;break;
    case "mismatch":body=`<p>${HE("v_mismatch")}</p>${docForm()}`;break;
    default:body=`<p>${HE("v_notfound")}</p>${docForm()}`;
  }
  const bs=store.bookingsOf(p.id),u=store.unreadForProperty(p.id);
  const air=`<span class="badge b-mute">${HE(p.airbnb?.status==="linked_unconfirmed"?"air_linked":"air_none")}</span>`;
  return `<div class="cols2">
    <div class="card"><div class="ch"><h2>${HE("ownership")}</h2>${ownBadge(p)}</div><p class="muted small">${HE("legalNameIs",{name:p.legalName})}</p>${body}</div>
    <div style="display:grid;gap:16px">
      <div class="card"><h2>${HE("summary")}</h2><div class="stats">
        <button class="stat obtn sec" data-action="o-tab" data-tab="bookings"><b>${bs.length}</b><span class="muted small">${HE("st_bookings")}</span></button>
        <button class="stat obtn sec" data-action="o-tab" data-tab="bookings"><b>${bs.filter(b=>b.status==="registered").length}</b><span class="muted small">${HE("st_registered")}</span></button>
        <button class="stat obtn sec" data-action="o-tab" data-tab="chat"><b>${u}</b><span class="muted small">${HE("st_unread")}</span></button></div></div>
      <div class="card"><div class="ch"><h2>${HE("airbnbH")}</h2>${air}</div>
        <p class="muted">${HE("airP")}</p>
        <button class="obtn sec" disabled>${HE("airConnect")}</button>
        <p class="muted small">${HE("airNote")}</p>
        <form id="o-airbnb-form" class="ofrm inline" novalidate><input class="oin" name="url" type="url" maxlength="300" placeholder="https://www.airbnb.com/rooms/12345678" value="${esc(p.airbnb?.listingUrl||"")}" aria-label="${HE("airLinkLabel")}"><button class="obtn sec">${HE("saveLink")}</button></form>
        <p class="err" id="air-err" hidden></p></div>
    </div></div>`;
}

/* ---------- bookings ---------- */
function bookingRows(p){
  const bs=store.bookingsOf(p.id);
  if(!bs.length)return `<p class="muted">${HE("noBookings")}</p>`;
  return bs.map(b=>`<div class="brow"><div><b>${esc(b.guest?.name||b.label||H("guest"))}</b>
      <span class="muted small">${esc(fd(b.checkIn))} – ${esc(fd(b.checkOut))} · ${HE("code")} <span class="mono">${esc(b.code)}</span>${b.label&&b.guest?` · ${esc(b.label)}`:""}</span>
      ${b.guest?`<span class="small">${esc(b.guest.email)} · ${esc(b.guest.phone||"—")} · ${HE("guestsN",{n:b.guest.guests})}</span>`:""}</div>
    <div class="row-gap">${b.status==="registered"?`<span class="badge b-ok">${HE("st_reg")}</span>`:`<span class="badge b-mute">${HE("st_inv")}</span>`}
      <button class="obtn sec sm" data-action="o-copy" data-text="${esc(bookingLink(b.code))}">${HE("copyLink")}</button></div></div>`).join("");
}
function tabBookings(p){
  const r=ostate.newRes;
  return `<div class="card"><h2>${HE("newBooking")}</h2>
    <form id="o-booking-form" class="ofrm cols">
      <label>${HE("checkInL")}<input class="oin" type="date" name="checkIn" required value="${dayIso(0)}"></label>
      <label>${HE("checkOutL")}<input class="oin" type="date" name="checkOut" required value="${dayIso(3)}"></label>
      <label>${HE("label")} <span class="muted small">${HE("optional")}</span><input class="oin" name="label" maxlength="60" placeholder="${HE("labelPh")}"></label>
      <button class="obtn">${HE("createCode")}</button>
    </form><p class="err" id="bk-err" hidden></p>
    ${r?`<div class="okbox"><p>${HE("codeIs")} <b class="mono">${esc(r.code)}</b></p><p class="mono small break">${esc(bookingLink(r.code))}</p>
      <div class="row-gap"><button class="obtn sec sm" data-action="o-copy" data-text="${esc(bookingLink(r.code))}">${HE("copyLink")}</button><button class="obtn sec sm" data-action="o-copy" data-text="${esc(r.code)}">${HE("copyCode")}</button></div></div>`:""}
    <p class="muted small">${HE("bookingsHint")}</p></div>
  <div class="card"><h2>${HE("bookingsH")}</h2><div id="bk-list">${bookingRows(p)}</div></div>`;
}

/* ---------- chat ---------- */
function threadsHtml(p){
  return store.bookingsOf(p.id).map(b=>{
    const ms=store.messages(b.id),last=ms[ms.length-1],u=store.unreadForBooking(b.id);
    return `<button class="thr" data-action="o-thread" data-bid="${esc(b.id)}" aria-current="${ostate.thread===b.id}"><b>${esc(b.guest?.name||b.label||H("guest"))} ${u?`<span class="dot">${u}</span>`:""}</b><span>${esc(fd(b.checkIn))} – ${esc(fd(b.checkOut))}</span><span>${esc(last?last.text:H("noMessages"))}</span></button>`;
  }).join("");
}
function tabChat(p){
  const bs=store.bookingsOf(p.id);
  if(!bs.length)return `<div class="card"><p class="muted">${HE("chatNoBookings")}</p></div>`;
  if(!ostate.thread||!bs.some(b=>b.id===ostate.thread)) ostate.thread=(bs.find(b=>store.messages(b.id).length)||bs[0]).id;
  store.markRead(ostate.thread);
  const b=store.booking(ostate.thread);
  return `<div class="ochat"><div class="threads" id="threads">${threadsHtml(p)}</div>
    <div class="card"><div class="ch"><h2>${esc(b.guest?.name||b.label||H("guest"))}</h2><span class="muted small">${esc(fd(b.checkIn))} – ${esc(fd(b.checkOut))}</span></div>
      <div class="msgs" id="o-msgs" aria-live="polite">${msgsHtml(b.id,"owner",state.lang)}</div>
      <form class="chatform" id="o-chat-form"><textarea class="oin" id="o-chat-in" rows="1" maxlength="2000" required placeholder="${HE("replyPh")}" aria-label="${HE("replyLabel")}"></textarea><button class="obtn">${HE("send")}</button></form></div></div>`;
}
function refreshOwnerChat(){
  const p=store.property(ostate.pid);if(!p)return;
  const t=document.getElementById("threads");if(t)t.innerHTML=threadsHtml(p);
  const m=document.getElementById("o-msgs");if(m){store.markRead(ostate.thread);m.innerHTML=msgsHtml(ostate.thread,"owner",state.lang);m.scrollTop=m.scrollHeight}
}

/* ---------- notes ---------- */
function tabNotes(p){
  const edit=ostate.noteEdit&&p.notes.find(n=>n.id===ostate.noteEdit);
  return `<div class="cols2"><div class="card"><h2>${HE(edit?"editNote":"newNote")}</h2>
    <p class="muted">${HE("notesP")}</p>
    <form id="o-note-form" class="ofrm">
      <label>${HE("title")}<input class="oin" name="title" required maxlength="80" value="${esc(edit?.title||"")}" placeholder="${HE("titlePh")}"></label>
      <label>${HE("text")}<textarea class="oin" name="body" required rows="6" maxlength="2000" placeholder="${HE("textPh")}">${esc(edit?.body||"")}</textarea></label>
      <div class="row-gap"><button class="obtn">${HE(edit?"save":"addNote")}</button>${edit?`<button type="button" class="obtn sec" data-action="o-note-cancel">${HE("cancel")}</button>`:""}</div>
    </form></div>
  <div class="card"><h2>${HE("notesH",{n:p.notes.length})}</h2>${p.notes.length?p.notes.map(n=>`<div class="nrow"><div><b>${esc(n.title)}</b><p class="muted pre">${esc(n.body)}</p></div>
    <div class="row-gap"><button class="obtn sec sm" data-action="o-note-edit" data-id="${esc(n.id)}">${HE("edit")}</button><button class="obtn sec sm" data-action="o-note-del" data-id="${esc(n.id)}">${HE("delete")}</button></div></div>`).join(""):`<p class="muted">${HE("noNotes")}</p>`}
    ${p.sections.notes===false?`<p class="muted small">${HE("notesHidden")}</p>`:""}</div></div>`;
}

/* ---------- customize ---------- */
function tabCustomize(p){
  const langs=Object.keys(p.content),cl=ostate.contentLang&&p.content[ostate.contentLang]?ostate.contentLang:p.defaultLang,c=p.content[cl]||{},i=p.info;
  const langName=code=>(LANGS.find(l=>l[0]===code)||[code,code])[1];
  return `<div class="cols2"><div style="display:grid;gap:16px">
    <div class="card"><h2>${HE("planH")}</h2><div class="opts"><button class="opt" data-action="o-plan" data-plan="basic" aria-pressed="${p.plan==="basic"}">Basic</button><button class="opt" data-action="o-plan" data-plan="pro" aria-pressed="${p.plan!=="basic"}">Pro</button></div>
      <p class="muted small">${HE("planP")}</p></div>
    <div class="card"><h2>${HE("sectionsH")}</h2><p class="muted">${HE("sectionsP")}</p>
      ${SECTION_KEYS.map(k=>`<label class="chk"><input type="checkbox" data-sec="${k}"${p.sections[k]!==false?" checked":""}> ${HE("sec_"+k)}</label>`).join("")}</div>
  </div>
  <div class="card"><h2>${HE("basicInfo")}</h2>
    <form id="o-info-form" class="ofrm">
      <div class="ofrm cols">
        <label>${HE("hostName")}<input class="oin" name="hostName" maxlength="40" value="${esc(i.hostName)}"></label>
        <label>${HE("phone")}<input class="oin" name="phone" type="tel" maxlength="30" value="${esc(i.phone)}"></label>
        <label>${HE("waNum")} <span class="muted small">${HE("digitsOnly")}</span><input class="oin" name="wa" inputmode="numeric" maxlength="20" pattern="[0-9]*" value="${esc(i.wa)}"></label>
        <label>${HE("wifiNet")}<input class="oin" name="ssid" maxlength="40" value="${esc(i.ssid)}"></label>
        <label>${HE("wifiPass")}<input class="oin" name="pass" maxlength="63" value="${esc(i.pass)}"></label>
        <label>${HE("checkInFrom")}<input class="oin" name="checkIn" type="time" value="${esc(i.checkIn)}"></label>
        <label>${HE("checkOutBy")}<input class="oin" name="checkOut" type="time" value="${esc(i.checkOut)}"></label>
        <label>${HE("doorCode")}<input class="oin" name="doorCode" maxlength="20" autocomplete="off" value="${esc(p.secret.doorCode)}"></label>
      </div>
      <label>${HE("textsLang")}${langs.length>1?"":` <span class="muted small">(${esc(langName(cl))})</span>`}
        ${langs.length>1?`<select class="oin" id="o-content-lang">${langs.map(l=>`<option value="${l}"${l===cl?" selected":""}>${esc(langName(l))}</option>`).join("")}</select>`:""}</label>
      <label>${HE("listingName")}<input class="oin" name="name" required maxlength="80" value="${esc(c.name)}"></label>
      <label>${HE("place")}<input class="oin" name="place" maxlength="120" value="${esc(c.place)}"></label>
      <label>${HE("greeting")} <span class="muted small">${HE("boldHint")}</span><textarea class="oin" name="greet" rows="3" maxlength="500">${esc(c.greet)}</textarea></label>
      <label>${HE("parking")}<input class="oin" name="parkV" maxlength="160" value="${esc(c.parkV)}"></label>
      <div class="row-gap"><button class="obtn">${HE("save")}</button>${ostate.flash?`<span class="badge b-ok" role="status">${HE(ostate.flash)}</span>`:""}</div>
    </form></div></div>`;
}
