const L=k=>tr(state.lang,k);
const NAV_KEYS=["wifi","arrive","appl","notes","where","rules","tips","chat"];

function langPicker(){
  return `<label class="langpick">${ICON.globe}<select id="lang-sel" aria-label="${esc(L("language"))}">${LANGS.map(([c,n])=>`<option value="${c}"${c===state.lang?" selected":""}>${esc(n)}</option>`).join("")}</select></label>`;
}

function renderLanding(){
  return `${WATERMARK()}<div class="wrap home"><div class="gtop"><b class="brand">${ICON.logo}TapStay</b>${langPicker()}</div>
  <main class="landing hero"><h1 class="hero-h">${splitWords(L("tagline"))}</h1>
    <div class="choices">
      <button class="choice primary" data-action="choose-guest"><span class="ci">${ICON.key}</span><span class="ct"><b>${esc(L("iAmGuest"))}</b><span>${esc(L("iAmGuestSub"))}</span></span><span class="ca">${ICON.arrow}</span></button>
      <button class="choice" data-action="choose-owner"><span class="ci">${ICON.host}</span><span class="ct"><b>${esc(L("iAmOwner"))}</b><span>${esc(L("iAmOwnerSub"))}</span></span><span class="ca">${ICON.arrow}</span></button>
    </div></main></div>`;
}
/* wraps each word so the headline can rise in word by word; plain text stays readable without JS */
function splitWords(text){
  return esc(text).split(/(\s+)/).map(w=>/^\s+$/.test(w)||!w?w:`<span class="w"><span>${w}</span></span>`).join("");
}

function renderGuestCode(){
  return `${WATERMARK()}<div class="wrap"><div class="gtop"><button class="linkbtn" data-action="back-landing">← ${esc(L("back"))}</button>${langPicker()}</div>
  <main class="landing"><h1>${esc(L("codeH"))}</h1><p class="place">${esc(L("codeP"))}</p>
    <form class="gform" id="f-code" novalidate>
      <label>${esc(L("codeLabel"))}<input id="code-in" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required value="${esc(state.code||"")}"${state.codeErr?' aria-invalid="true" aria-describedby="code-err"':""}></label>
      ${state.codeErr?`<p class="err" id="code-err" role="alert">${esc(L(state.codeErr==="locked"?"codeLocked":"codeInvalid"))}</p>`:""}
      <button class="pbtn submit" style="padding:12px">${esc(L("cont"))}</button>
    </form></main></div>`;
}

function renderGuestDetails(b){
  const p=store.property(b.propertyId),{c}=contentFor(p,state.lang);
  return `${WATERMARK()}<div class="wrap"><div class="gtop"><button class="linkbtn" data-action="leave">← ${esc(L("back"))}</button>${langPicker()}</div>
  <main class="landing"><div><p class="label">${esc(c.name)}</p><h1>${esc(L("detailsH"))}</h1></div><p class="place">${esc(L("detailsP"))}</p>
    <form class="gform" id="f-details">
      <label>${esc(L("fullName"))}<input name="name" required maxlength="80" autocomplete="name"></label>
      <label>${esc(L("email"))}<input name="email" type="email" required maxlength="120" autocomplete="email"></label>
      <label>${esc(L("phone"))}<input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>
      <label>${esc(L("guestsN"))}<input name="guests" type="number" min="1" max="20" value="1" required></label>
      <p class="hint">${esc(L("privacy"))}</p>
      <button class="pbtn submit" style="padding:12px">${esc(L("saveDetails"))}</button>
    </form></main></div>`;
}

function contentFor(p,lang){
  if(p.content[lang])return{c:p.content[lang],fallback:false};
  const k=p.content.en?"en":p.defaultLang;
  return{c:p.content[k]||Object.values(p.content)[0],fallback:true};
}

function msgsHtml(bid,me,lang){
  const ms=store.messages(bid);
  if(!ms.length)return `<p class="chat-empty">${esc(me==="guest"?L("chatEmpty"):H("chatEmptyHost"))}</p>`;
  return ms.map(m=>`<div class="msg ${m.from===me?"me":""}"><p>${esc(m.text)}</p><time datetime="${esc(m.at)}">${esc(fmtTime(m.at,lang))}</time></div>`).join("");
}

function renderGuestPage(p,b,preview){
  if(!(preview&&!ed.hidden)) theme=sanitizeTheme((p.plan||store.owner()?.plan)==="pro"?p.theme:null);
  applyTheme();
  const {c,fallback}=contentFor(p,state.lang),i=p.info,pro=(p.plan||store.owner()?.plan)==="pro",on=k=>p.sections?.[k]!==false,e=esc;
  const verified=["matched","approved"].includes(p.verification?.ownership);
  const secs=[];
  const head=(lk,hk)=>`<div><div class="label">${e(L(lk))}</div><h2>${e(L(hk))}</h2></div>`;

  if(on("wifi")&&i.ssid) secs.push(["wifi",`<section id="wifi"><div class="wifi">
    ${head("wifiL","wifiH")}
    <div class="field"><div><div class="label">${e(L("ssid"))}</div><div class="v" id="v-ssid">${e(i.ssid)}</div></div><button class="copy pbtn" data-action="copy" data-copy="ssid">${e(L("copy"))}</button></div>
    ${i.pass?`<div class="field"><div><div class="label">${e(L("pass"))}</div><div class="v" id="v-pass">${e(i.pass)}</div></div><button class="copy pbtn" data-action="copy" data-copy="pass">${e(L("copy"))}</button></div>`:""}
    <div class="qrrow"><div class="qr" id="qr"></div><p>${e(L("qr"))}</p></div></div></section>`]);

  if(on("contact")&&i.phone) secs.push(["contact",`<section id="contact"><div class="label">${e(L("contactL"))}${i.hostName?": "+e(i.hostName):""}</div><div class="contact">
    <a class="cbtn pbtn" href="tel:${telHref(i.phone)}"><b>${e(L("call"))}</b><small>${e(i.phone)}</small></a>
    ${i.wa?`<a class="cbtn sec" href="https://wa.me/${digits(i.wa)}" target="_blank" rel="noopener"><b>${e(L("wa"))}</b><small>${e(i.phone)}</small></a>`:""}
  </div></section>`]);

  if(pro){
    const steps=c.steps||[], door=`<button class="reveal" data-action="reveal-door" type="button">${e(L("show"))}</button><span id="reveal-msg" aria-live="polite"></span>`;
    const items=steps.map(s=>`<li><div>${e(s.text)}${s.door?door:""}${s.photo?`<div class="ph">${e(s.photo)}</div>`:""}</div></li>`);
    if(!steps.some(s=>s.door)&&p.secret.doorCode) items.push(`<li><div>${e(L("doorCode"))} ${door}</div></li>`);
    if(on("arrive")&&(i.checkIn||i.checkOut||items.length)) secs.push(["arrive",`<section id="arrive">${head("arriveL","arriveH")}
      <div class="times">${i.checkIn?`<div class="time"><span>${e(L("checkIn"))}</span><b>${e(L("from").replace("{t}",i.checkIn))}</b></div>`:""}${i.checkOut?`<div class="time"><span>${e(L("checkOut"))}</span><b>${e(L("until").replace("{t}",i.checkOut))}</b></div>`:""}</div>
      ${items.length?`<ol class="steps">${items.join("")}</ol>`:""}
      ${c.parkV?`<div class="rows"><div class="row"><span>${e(L("park"))}</span><span>${e(c.parkV)}</span></div></div>`:""}</section>`]);
    if(on("appl")&&c.appl?.length) secs.push(["appl",`<section id="appl">${head("applL","applH")}
      ${c.appl.map(a=>`<details><summary>${e(a[0])}</summary><ul>${a[1].map(x=>`<li>${e(x)}</li>`).join("")}</ul></details>`).join("")}</section>`]);
    if(on("notes")&&p.notes?.length) secs.push(["notes",`<section id="notes">${head("notesL","notesH")}
      ${p.notes.map(n=>`<details><summary>${e(n.title)}</summary><p class="notebody">${e(n.body)}</p></details>`).join("")}</section>`]);
    if(on("where")&&c.where?.length) secs.push(["where",`<section id="where">${head("whereL","whereH")}
      <div class="rows">${c.where.map(w=>`<div class="row"><span>${e(w[0])}</span><span>${e(w[1])}</span></div>`).join("")}</div></section>`]);
    if(on("rules")&&(c.rules?.length||c.waste?.length||c.sos?.length)) secs.push(["rules",`<section id="rules">${head("rulesL","rulesH")}
      ${c.rules?.length?`<ul class="rules">${c.rules.map(r=>`<li>${e(r)}</li>`).join("")}</ul>`:""}
      ${c.waste?.length?`<h3>${e(L("wasteH"))}</h3><div class="waste">${c.waste.map(w=>`<div class="bin"><i style="background:${safeColor(w[0])}"></i><b>${e(w[1])}</b><span>${e(w[2])}</span></div>`).join("")}</div>`:""}
      ${c.sos?.length?`<h3>${e(L("sosH"))}</h3><div class="sos">${c.sos.map(s=>`<div><b>${e(s[0])}</b><span>${e(s[1])}</span></div>`).join("")}</div>`:""}</section>`]);
    if(on("tips")&&c.tips?.length) secs.push(["tips",`<section id="tips">${head("tipsL","tipsH")}
      <div class="tips">${c.tips.map(x=>`<div class="tip"><span class="k">${e(x[0])}</span><b>${e(x[1])}</b><p>${e(x[2])}</p></div>`).join("")}</div></section>`]);
  } else {
    secs.push(["upsell",`<section><div class="upsell">${e(L("upsell"))}</div></section>`]);
  }

  if(on("chat")) secs.push(["chat",`<section id="chat">${head("chatL","chatH")}<div class="chatbox">${preview
    ?`<p class="place">${e(L("chatPreview"))}</p>`
    :`<div class="msgs" id="chat-msgs" aria-live="polite">${msgsHtml(b.id,"guest",state.lang)}</div>
      <form class="chatform" id="f-chat"><textarea id="chat-in" rows="1" maxlength="2000" required placeholder="${e(L("chatPh"))}" aria-label="${e(L("chatPh"))}"></textarea><button class="pbtn">${e(L("chatSend"))}</button></form>`}</div></section>`]);

  const nav=pro?secs.filter(([k])=>NAV_KEYS.includes(k)):[];
  const top=preview
    ?`<div class="gtop"><div class="row-gap"><button class="linkbtn" data-action="back-dash">${HE("dashboard")}</button><button class="open-ed" id="open-ed" aria-expanded="false" aria-controls="ed"><i aria-hidden="true"></i>${HE("design")}</button></div>${langPicker()}</div>`
    :`<div class="gtop"><b class="brand">${ICON.logo}TapStay</b><div class="row-gap">${langPicker()}<button class="linkbtn" data-action="leave">${e(L("leave"))}</button></div></div>`;
  const initial=([...(c.name||"").trim().split(/\s+/).pop()||""][0]||"").toUpperCase();

  return `${WATERMARK()}<div class="wrap">${top}<main>
    ${p.coverUrl?`<div class="banner cover"><img src="${e(p.coverUrl)}" alt="${e(c.photo||c.name)}"></div>`:pro?`<div class="banner" role="img" aria-label="${e(c.photo||c.name)}">${c.photo?`<span>${e(c.photo)}</span>`:""}</div>`:""}
    <header class="head">${pro?`<div class="logo" aria-hidden="true">${e(initial)}</div>`:""}<div><h1>${e(c.name)}</h1><p class="place">${e(c.place)}</p>${verified?`<span class="vbadge">${ICON.check}${e(L("verified"))}</span>`:""}</div></header>
    ${c.greet?`<p class="greet">${richEsc(c.greet)}</p>`:""}
    ${fallback?`<p class="hint" style="margin-top:8px">${e(L("hostLang"))}</p>`:""}
    ${b?`<p class="stay"><b>${e(L("stay"))}:</b> ${e(fmtDay(b.checkIn,state.lang))} – ${e(fmtDay(b.checkOut,state.lang))}</p>`:""}
    ${nav.length>1?`<nav class="nav">${nav.map(([k])=>`<a href="#${k}">${e(L("nav_"+k))}</a>`).join("")}</nav>`:""}
    ${secs.map(s=>s[1]).join("")}
    <footer><span>${e(L("sign"))}: ${e(p.signId)}</span><span>${e(L("powered"))} <b>TapStay</b></span></footer>
  </main></div>`;
}

function afterGuestPage(p){
  const q=document.getElementById("qr");
  if(q){
    if(window.QRCode) new QRCode(q,{text:`WIFI:T:WPA;S:${wifiEsc(p.info.ssid)};P:${wifiEsc(p.info.pass)};;`,width:224,height:224,colorDark:"#1d1a17",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});
    else q.innerHTML=`<span class="qr-fallback">${esc(L("qrFail"))}</span>`;
  }
  const m=document.getElementById("chat-msgs"); if(m)m.scrollTop=m.scrollHeight;
}

function refreshGuestChat(){
  const m=document.getElementById("chat-msgs"); if(!m)return;
  m.innerHTML=msgsHtml(state.bookingId,"guest",state.lang); m.scrollTop=m.scrollHeight;
}
