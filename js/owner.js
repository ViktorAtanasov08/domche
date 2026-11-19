const OTABS=[["overview","Преглед"],["bookings","Резервации"],["chat","Чат"],["notes","Бележки"],["customize","Персонализиране"],["theme","Оформление"]];
const SECTION_LABELS=[["wifi","Wi‑Fi (мрежа, парола, QR код)"],["contact","Контакт с домакина"],["arrive","Пристигане, часове и код за вратата"],["appl","Уреди"],["notes","Бележки"],["where","Къде е… (табло, вода, пожарогасител)"],["rules","Правила, отпадъци, спешни номера"],["tips","Препоръки наблизо"],["chat","Чат на живо"]];
const OWN={
  matched:["b-ok","Собствеността съвпада с публичните регистри"],
  approved:["b-ok","Собствеността е потвърдена с документ"],
  pending_review:["b-warn","Документът се преглежда"],
  mismatch:["b-bad","Името не съвпада с регистъра"],
  not_found:["b-warn","Няма публичен регистър за адреса"]
};
const fd=iso=>fmtDay(iso,"bg"), fdt=iso=>fmtDateTime(iso,"bg");

function ownBadge(p){
  const [cls,txt]=OWN[p.verification?.ownership]||["b-mute","Непроверена собственост"];
  return `<span class="badge ${cls}">${cls==="b-ok"?ICON.check:""}${esc(txt)}</span>`;
}

function renderOwnerLogin(){
  return `<div class="oapp narrow"><div class="otop"><span class="obrand">lepni.me <span>за домакини</span></span><button class="obtn sec sm" data-action="back-landing">← Назад</button></div>
  <div class="card"><h1>Вход за домакини</h1><p class="muted">Управлявайте имотите си, гостите и съобщенията на едно място.</p>
    <form id="o-login" class="ofrm">
      <label>Имейл<input class="oin" type="email" name="email" required autocomplete="email"></label>
      <label>Име <span class="muted small">(само при първи вход)</span><input class="oin" name="name" maxlength="80" autocomplete="name"></label>
      <button class="obtn">Влез</button>
    </form>
    <p class="muted small">Демо: без парола. В истинската версия входът е с еднократен линк по имейл. Пробвайте с <code>anna@example.com</code>.</p></div></div>`;
}

function renderOwnerTop(){
  const email=state.ownerEmail,list=store.notificationsOf(email),n=list.filter(x=>!x.read).length;
  const perm="Notification" in window?Notification.permission:"unsupported";
  const permTxt={granted:"разрешени",denied:"блокирани в браузъра",default:"не са разрешени",unsupported:"не се поддържат"}[perm];
  const owner=store.owner(email);
  const panel=ostate.bellOpen?`<div class="npanel" role="region" aria-label="Известия">
      <div><b>Известия</b></div>
      ${list.length?list.slice(0,20).map(x=>`<button class="nitem${x.read?"":" unread"}" data-action="o-notif" data-pid="${esc(x.pid)}" data-bid="${esc(x.bid||"")}"><span>${esc(x.text)}</span><span class="muted small">${esc(fdt(x.at))}${x.email?" · имейл: изисква сървър":""}</span></button>`).join(""):`<p class="muted">Няма известия.</p>`}
      <div class="nfoot">
        <div class="row-gap"><span>Известия в браузъра: ${permTxt}</span>${perm==="default"?`<button class="obtn sec sm" data-action="o-perm">Разреши</button>`:""}</div>
        <label class="chk"><input type="checkbox" id="o-email-pref"${owner?.prefs?.email?" checked":""}> Имейл до ${esc(email)}</label>
        <p class="muted small">Имейлите изискват сървър (напр. услуга за транзакционни имейли). В демото не се изпращат.</p>
      </div></div>`:"";
  return `<div class="otop" id="otop"><button class="obrand" data-action="o-list">lepni.me <span>домакин</span></button>
    <div class="oright"><div class="bellwrap"><button class="obtn sec sm bell" data-action="o-bell" aria-expanded="${ostate.bellOpen}" aria-label="Известия${n?`, ${n} нови`:""}">${ICON.bell}${n?`<span class="dot">${n}</span>`:""}</button>${panel}</div>
    <span class="muted small hide-sm">${esc(email)}</span><button class="obtn sec sm" data-action="o-logout">Изход</button></div></div>`;
}

function renderOwner(){
  let body="";
  if(ostate.view==="add") body=renderAddProperty();
  else if(ostate.view==="property"&&store.property(ostate.pid)) body=renderPropertyView(store.property(ostate.pid));
  else {ostate.view="list";body=renderPropertyList()}
  return `<div class="oapp">${renderOwnerTop()}${body}</div>`;
}

function renderPropertyList(){
  const props=store.propertiesOf(state.ownerEmail);
  return `<div class="ch"><h1>Моите имоти</h1><span class="muted">${props.length} ${props.length===1?"имот":"имота"}</span></div>
  <div class="grid">${props.map(p=>{
    const nb=store.bookingsOf(p.id).length,u=store.unreadForProperty(p.id);
    return `<button class="pcard" data-action="o-open" data-pid="${esc(p.id)}"><b>${esc(p.name)}</b><span class="muted">${esc(p.address)}</span>${ownBadge(p)}
      <span class="muted small">${nb} ${nb===1?"резервация":"резервации"} · план ${p.plan==="basic"?"Basic":"Pro"}${u?` · <b class="ucount">${u} непрочетени</b>`:""}</span></button>`;
  }).join("")}
  <button class="pcard add" data-action="o-add"><b>+ Добави имот</b><span class="muted">Адрес, име на собственика и проверка в регистрите</span></button></div>`;
}

function renderAddProperty(){
  return `<div><button class="obtn sec sm" data-action="o-list">← Всички имоти</button></div>
  <div class="card" style="max-width:640px"><h1>Добави имот</h1>
    <p class="muted">Проверяваме дали името ви съвпада със собственика в публичните имотни регистри, където са достъпни. Ако няма запис или името е различно, можете да качите документ за дистанционен преглед.</p>
    <form id="o-add-form" class="ofrm">
      <label>Име на обявата<input class="oin" name="name" required maxlength="80" placeholder="напр. Апартамент Морска градина"></label>
      <label>Адрес на имота<input class="oin" name="address" required maxlength="160" autocomplete="street-address"></label>
      <label>Законно име на собственика<input class="oin" name="legalName" required maxlength="120" autocomplete="name"><span class="muted small" style="font-weight:400">Както е записано в нотариалния акт или имотния регистър.</span></label>
      <label>Език, на който ще пишете текстовете за гости<select class="oin" name="lang">${LANGS.map(([c,n])=>`<option value="${c}"${c==="bg"?" selected":""}>${esc(n)}</option>`).join("")}</select></label>
      <button class="obtn"${ostate.checking?" disabled":""}>${ostate.checking?"Проверявам публичните регистри…":"Провери и добави"}</button>
    </form>
    <details><summary>Демо адреси в регистъра</summary><ul>${PUBLIC_RECORDS.map(r=>`<li>${esc(r.address)} — ${esc(r.owner)}</li>`).join("")}<li>Всеки друг адрес връща „няма публичен регистър“.</li></ul></details>
  </div>`;
}

function renderPropertyView(p){
  const u=store.unreadForProperty(p.id);
  return `<div><button class="obtn sec sm" data-action="o-list">← Всички имоти</button></div>
  <div class="phead"><div><h1>${esc(p.name)}</h1><p class="muted">${esc(p.address)}</p></div><div class="row-gap">${ownBadge(p)}<button class="obtn sec" data-action="o-preview">Виж като гост</button></div></div>
  <div class="tabs" role="tablist" id="otabs">${OTABS.map(([k,l])=>`<button role="tab" aria-selected="${ostate.tab===k}" data-action="o-tab" data-tab="${k}">${l}${k==="chat"&&u?` <span class="dot">${u}</span>`:""}</button>`).join("")}</div>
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
    <label>Документ за собственост (PDF, JPG или PNG, до 10 MB)<input class="oin" type="file" name="doc" accept="application/pdf,image/jpeg,image/png" required></label>
    <p class="muted small">Подходящи: нотариален акт, извлечение от имотния регистър, данъчна оценка. Преди качване заличете всичко освен вашето име и адреса на имота — ЕГН, номера на сметки, подписи.</p>
    <p class="err" id="doc-err" hidden></p>
    <button class="obtn">Изпрати за преглед</button>
    <p class="muted small">Демо: файлът не се качва никъде, запазва се само името му.</p></form>`;
}
function tabOverview(p){
  const v=p.verification||{};let body;
  switch(v.ownership){
    case "matched":body=`<p>Името <b>${esc(p.legalName)}</b> съвпада със собственика в публичния регистър.</p><p class="muted small">Проверено: ${esc(fdt(v.checkedAt))} · Източник: ${esc(v.source)}</p>`;break;
    case "approved":body=`<p>Документът за собственост е прегледан и одобрен.</p><p class="muted small">${esc(v.doc?.name||"")} · одобрен ${esc(fdt(v.reviewedAt))}</p>`;break;
    case "pending_review":body=`<p>Получихме <b>${esc(v.doc?.name||"документа")}</b>. Прегледът е дистанционен и обикновено отнема до 3 работни дни.</p><p class="muted small">Качен: ${esc(fdt(v.doc?.uploadedAt))}</p><button class="obtn sec sm" data-action="o-approve-doc">Демо: одобри документа</button>`;break;
    case "mismatch":body=`<p>Публичният регистър показва друг собственик за този адрес. Това се случва при съсобственост, фирма-собственик или ако в Airbnb ползвате друго име.</p>${docForm()}`;break;
    default:body=`<p>За този адрес няма достъпен публичен регистър или в него няма запис.</p>${docForm()}`;
  }
  const bs=store.bookingsOf(p.id),u=store.unreadForProperty(p.id);
  const air=p.airbnb?.status==="linked_unconfirmed"?`<span class="badge b-mute">Линк добавен · достъпът не е потвърден</span>`:`<span class="badge b-mute">Няма добавена обява</span>`;
  return `<div class="cols2">
    <div class="card"><div class="ch"><h2>Собственост</h2>${ownBadge(p)}</div><p class="muted small">Законно име: ${esc(p.legalName)}</p>${body}</div>
    <div style="display:grid;gap:16px">
      <div class="card"><h2>Накратко</h2><div class="stats">
        <button class="stat obtn sec" data-action="o-tab" data-tab="bookings"><b>${bs.length}</b><span class="muted small">резервации</span></button>
        <button class="stat obtn sec" data-action="o-tab" data-tab="bookings"><b>${bs.filter(b=>b.status==="registered").length}</b><span class="muted small">регистрирани гости</span></button>
        <button class="stat obtn sec" data-action="o-tab" data-tab="chat"><b>${u}</b><span class="muted small">непрочетени</span></button></div></div>
      <div class="card"><div class="ch"><h2>Обява в Airbnb</h2>${air}</div>
        <p class="muted">Това показва, че управлявате обявата — отделно от собствеността. Значката „Verified Location“ на Airbnb потвърждава, че обявата е реална и на точното място, но не доказва, че домакинът е собственик.</p>
        <button class="obtn sec" disabled>Свържи акаунт в Airbnb</button>
        <p class="muted small">Airbnb дава API достъп само на одобрени партньори, затова директно свързване още не е налично.</p>
        <form id="o-airbnb-form" class="ofrm inline" novalidate><input class="oin" name="url" type="url" maxlength="300" placeholder="https://www.airbnb.com/rooms/12345678" value="${esc(p.airbnb?.listingUrl||"")}" aria-label="Линк към обявата в Airbnb"><button class="obtn sec">Запази линка</button></form>
        <p class="err" id="air-err" hidden></p></div>
    </div></div>`;
}

/* ---------- bookings ---------- */
function bookingRows(p){
  const bs=store.bookingsOf(p.id);
  if(!bs.length)return `<p class="muted">Още няма резервации.</p>`;
  return bs.map(b=>`<div class="brow"><div><b>${esc(b.guest?.name||b.label||"Гост")}</b>
      <span class="muted small">${esc(fd(b.checkIn))} – ${esc(fd(b.checkOut))} · код <span class="mono">${esc(b.code)}</span>${b.label&&b.guest?` · ${esc(b.label)}`:""}</span>
      ${b.guest?`<span class="small">${esc(b.guest.email)} · ${esc(b.guest.phone||"—")} · ${esc(b.guest.guests)} ${b.guest.guests==1?"гост":"гости"}</span>`:""}</div>
    <div class="row-gap">${b.status==="registered"?`<span class="badge b-ok">Данните са попълнени</span>`:`<span class="badge b-mute">Поканен</span>`}
      <button class="obtn sec sm" data-action="o-copy" data-text="${esc(bookingLink(b.code))}">Копирай линка</button></div></div>`).join("");
}
function tabBookings(p){
  const r=ostate.newRes;
  return `<div class="card"><h2>Нова резервация</h2>
    <form id="o-booking-form" class="ofrm cols">
      <label>Настаняване<input class="oin" type="date" name="checkIn" required value="${dayIso(0)}"></label>
      <label>Напускане<input class="oin" type="date" name="checkOut" required value="${dayIso(3)}"></label>
      <label>Бележка <span class="muted small">(по избор)</span><input class="oin" name="label" maxlength="60" placeholder="напр. Семейство Петрови"></label>
      <button class="obtn">Създай код и линк</button>
    </form><p class="err" id="bk-err" hidden></p>
    ${r?`<div class="okbox"><p>Код: <b class="mono">${esc(r.code)}</b></p><p class="mono small break">${esc(bookingLink(r.code))}</p>
      <div class="row-gap"><button class="obtn sec sm" data-action="o-copy" data-text="${esc(bookingLink(r.code))}">Копирай линка</button><button class="obtn sec sm" data-action="o-copy" data-text="${esc(r.code)}">Копирай кода</button></div></div>`:""}
    <p class="muted small">Изпратете линка или кода на госта. Той попълва данните си и получава страницата. Кодът за вратата се показва само по време на престоя.</p></div>
  <div class="card"><h2>Резервации</h2><div id="bk-list">${bookingRows(p)}</div></div>`;
}

/* ---------- chat ---------- */
function threadsHtml(p){
  return store.bookingsOf(p.id).map(b=>{
    const ms=store.messages(b.id),last=ms[ms.length-1],u=store.unreadForBooking(b.id);
    return `<button class="thr" data-action="o-thread" data-bid="${esc(b.id)}" aria-current="${ostate.thread===b.id}"><b>${esc(b.guest?.name||b.label||"Гост")} ${u?`<span class="dot">${u}</span>`:""}</b><span>${esc(fd(b.checkIn))} – ${esc(fd(b.checkOut))}</span><span>${esc(last?last.text:"Няма съобщения")}</span></button>`;
  }).join("");
}
function tabChat(p){
  const bs=store.bookingsOf(p.id);
  if(!bs.length)return `<div class="card"><p class="muted">Чатът започва, когато създадете резервация и гостът отвори страницата.</p></div>`;
  if(!ostate.thread||!bs.some(b=>b.id===ostate.thread)) ostate.thread=(bs.find(b=>store.messages(b.id).length)||bs[0]).id;
  store.markRead(ostate.thread);
  const b=store.booking(ostate.thread);
  return `<div class="ochat"><div class="threads" id="threads">${threadsHtml(p)}</div>
    <div class="card"><div class="ch"><h2>${esc(b.guest?.name||b.label||"Гост")}</h2><span class="muted small">${esc(fd(b.checkIn))} – ${esc(fd(b.checkOut))}</span></div>
      <div class="msgs" id="o-msgs" aria-live="polite">${msgsHtml(b.id,"owner","bg")}</div>
      <form class="chatform" id="o-chat-form"><textarea class="oin" id="o-chat-in" rows="1" maxlength="2000" required placeholder="Отговор…" aria-label="Отговор до госта"></textarea><button class="obtn">Изпрати</button></form></div></div>`;
}
function refreshOwnerChat(){
  const p=store.property(ostate.pid);if(!p)return;
  const t=document.getElementById("threads");if(t)t.innerHTML=threadsHtml(p);
  const m=document.getElementById("o-msgs");if(m){store.markRead(ostate.thread);m.innerHTML=msgsHtml(ostate.thread,"owner","bg");m.scrollTop=m.scrollHeight}
}

/* ---------- notes ---------- */
function tabNotes(p){
  const edit=ostate.noteEdit&&p.notes.find(n=>n.id===ostate.noteEdit);
  return `<div class="cols2"><div class="card"><h2>${edit?"Редактирай бележка":"Нова бележка"}</h2>
    <p class="muted">Напишете веднъж нещата, които гостите питат всеки път — например уред с надписи на чужд език.</p>
    <form id="o-note-form" class="ofrm">
      <label>Заглавие<input class="oin" name="title" required maxlength="80" value="${esc(edit?.title||"")}" placeholder="напр. Пералня (надписите са на гръцки)"></label>
      <label>Текст<textarea class="oin" name="body" required rows="6" maxlength="2000" placeholder="„Βαμβακερά“ = памук 40°. Завъртете копчето до него и натиснете ▷ Start.">${esc(edit?.body||"")}</textarea></label>
      <div class="row-gap"><button class="obtn">${edit?"Запази":"Добави бележка"}</button>${edit?`<button type="button" class="obtn sec" data-action="o-note-cancel">Откажи</button>`:""}</div>
    </form></div>
  <div class="card"><h2>Бележки (${p.notes.length})</h2>${p.notes.length?p.notes.map(n=>`<div class="nrow"><div><b>${esc(n.title)}</b><p class="muted pre">${esc(n.body)}</p></div>
    <div class="row-gap"><button class="obtn sec sm" data-action="o-note-edit" data-id="${esc(n.id)}">Редактирай</button><button class="obtn sec sm" data-action="o-note-del" data-id="${esc(n.id)}">Изтрий</button></div></div>`).join(""):`<p class="muted">Още няма бележки.</p>`}
    ${p.sections.notes===false?`<p class="muted small">Секцията „Бележки“ е скрита в Персонализиране.</p>`:""}</div></div>`;
}

/* ---------- customize ---------- */
function tabCustomize(p){
  const langs=Object.keys(p.content),cl=ostate.contentLang&&p.content[ostate.contentLang]?ostate.contentLang:p.defaultLang,c=p.content[cl]||{},i=p.info;
  const langName=code=>(LANGS.find(l=>l[0]===code)||[code,code])[1];
  return `<div class="cols2"><div style="display:grid;gap:16px">
    <div class="card"><h2>План</h2><div class="opts"><button class="opt" data-action="o-plan" data-plan="basic" aria-pressed="${p.plan==="basic"}">Basic</button><button class="opt" data-action="o-plan" data-plan="pro" aria-pressed="${p.plan!=="basic"}">Pro</button></div>
      <p class="muted small">Basic показва само Wi‑Fi, контакт и чат. Pro добавя пристигане, уреди, бележки, правила и препоръки.</p></div>
    <div class="card"><h2>Секции на страницата</h2><p class="muted">Скрийте каквото не ви трябва. Празните секции се скриват сами.</p>
      ${SECTION_LABELS.map(([k,l])=>`<label class="chk"><input type="checkbox" data-sec="${k}"${p.sections[k]!==false?" checked":""}> ${esc(l)}</label>`).join("")}</div>
  </div>
  <div class="card"><h2>Основна информация</h2>
    <form id="o-info-form" class="ofrm">
      <div class="ofrm cols">
        <label>Име на домакина<input class="oin" name="hostName" maxlength="40" value="${esc(i.hostName)}"></label>
        <label>Телефон<input class="oin" name="phone" type="tel" maxlength="30" value="${esc(i.phone)}"></label>
        <label>WhatsApp номер <span class="muted small">(само цифри)</span><input class="oin" name="wa" inputmode="numeric" maxlength="20" pattern="[0-9]*" value="${esc(i.wa)}"></label>
        <label>Wi‑Fi мрежа<input class="oin" name="ssid" maxlength="40" value="${esc(i.ssid)}"></label>
        <label>Wi‑Fi парола<input class="oin" name="pass" maxlength="63" value="${esc(i.pass)}"></label>
        <label>Настаняване от<input class="oin" name="checkIn" type="time" value="${esc(i.checkIn)}"></label>
        <label>Напускане до<input class="oin" name="checkOut" type="time" value="${esc(i.checkOut)}"></label>
        <label>Код за вратата<input class="oin" name="doorCode" maxlength="20" autocomplete="off" value="${esc(p.secret.doorCode)}"></label>
      </div>
      <label>Език на текстовете${langs.length>1?"":` <span class="muted small">(${esc(langName(cl))})</span>`}
        ${langs.length>1?`<select class="oin" id="o-content-lang">${langs.map(l=>`<option value="${l}"${l===cl?" selected":""}>${esc(langName(l))}</option>`).join("")}</select>`:""}</label>
      <label>Име на обявата<input class="oin" name="name" required maxlength="80" value="${esc(c.name)}"></label>
      <label>Местоположение<input class="oin" name="place" maxlength="120" value="${esc(c.place)}"></label>
      <label>Поздрав <span class="muted small">(&lt;b&gt;…&lt;/b&gt; за удебелен текст)</span><textarea class="oin" name="greet" rows="3" maxlength="500">${esc(c.greet)}</textarea></label>
      <label>Паркиране<input class="oin" name="parkV" maxlength="160" value="${esc(c.parkV)}"></label>
      <div class="row-gap"><button class="obtn">Запази</button>${ostate.flash?`<span class="badge b-ok" role="status">${esc(ostate.flash)}</span>`:""}</div>
    </form></div></div>`;
}
