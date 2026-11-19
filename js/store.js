/* Mock backend. Everything lives in this browser's localStorage so two tabs (host + guest) can talk to each other live.
   Every function here maps to a future server endpoint; the door code and ownership checks in particular must move server-side. */
const DB_KEY="lepni-db";
let db=null;

function readDb(){try{const s=localStorage.getItem(DB_KEY);return s?JSON.parse(s):null}catch(_){return null}}
function persist(){try{localStorage.setItem(DB_KEY,JSON.stringify(db))}catch(_){}}
function mutate(fn){const fresh=readDb();if(fresh&&fresh.version===1)db=fresh;const r=fn(db);persist();return r}
const uid=p=>p+"_"+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const normCode=c=>String(c||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
const norm=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/ß/g,"ss")
  .replace(/strasse\b/g,"str").replace(/[^a-z0-9Ͱ-ϿЀ-ӿ]+/g," ").trim();

function newCode(){
  const A="ABCDEFGHJKMNPQRSTUVWXYZ23456789",buf=new Uint32Array(6);
  for(;;){crypto.getRandomValues(buf);const c=[...buf].map(n=>A[n%A.length]).join("");if(!Object.values(db.bookings).some(b=>b.code===c))return c}
}

function namesMatch(entered,record){
  const a=new Set(norm(entered).split(" ").filter(Boolean)),r=norm(record).split(" ").filter(Boolean);
  return r.length>0&&r.filter(t=>a.has(t)).length>=Math.min(2,r.length)&&[...a].every(t=>r.includes(t));
}

const store={
  init(){db=readDb();if(!db||db.version!==1){db=buildSeed();persist()}},
  reload(){const fresh=readDb();if(fresh&&fresh.version===1)db=fresh},
  resetDemo(){db=buildSeed();persist()},

  owner:email=>db.owners[email],
  upsertOwner(email,name){
    const k=String(email).trim().toLowerCase();
    return mutate(d=>{d.owners[k]=d.owners[k]||{email:k,name:"",prefs:{email:true},createdAt:new Date().toISOString()};if(name)d.owners[k].name=name.trim();return d.owners[k]});
  },
  setOwnerPref(email,k,v){mutate(d=>{d.owners[email].prefs[k]=v})},

  propertiesOf:email=>Object.values(db.properties).filter(p=>p.ownerEmail===email).sort((a,b)=>a.createdAt<b.createdAt?-1:1),
  property:id=>db.properties[id],
  createProperty({ownerEmail,name,address,legalName,lang,verification}){
    return mutate(d=>{
      const id=uid("p");
      d.properties[id]={id,ownerEmail,name,address,legalName,defaultLang:lang,plan:"pro",
        signId:newCode().slice(0,4)+"-"+newCode().slice(0,2),
        info:{hostName:(d.owners[ownerEmail]?.name||"").split(" ")[0],phone:"",wa:"",ssid:"",pass:"",checkIn:"15:00",checkOut:"10:00"},
        secret:{doorCode:""},sections:{...ALL_SECTIONS},notes:[],verification,airbnb:{listingUrl:"",status:"none"},theme:null,
        content:{[lang]:emptyContent(name,address)},createdAt:new Date().toISOString()};
      return d.properties[id];
    });
  },
  updateProperty(id,patch){mutate(d=>{Object.assign(d.properties[id],patch)})},
  editProperty(id,fn){mutate(d=>{fn(d.properties[id])})},

  bookingsOf:pid=>Object.values(db.bookings).filter(b=>b.propertyId===pid).sort((a,b)=>a.checkIn<b.checkIn?1:-1),
  booking:id=>db.bookings[id],
  bookingByCode(code){const c=normCode(code);return c?Object.values(db.bookings).find(b=>b.code===c):undefined},
  createBooking(pid,{checkIn,checkOut,label}){
    return mutate(d=>{const id=uid("b");d.bookings[id]={id,propertyId:pid,code:newCode(),label:label||"",checkIn,checkOut,status:"invited",guest:null,createdAt:new Date().toISOString()};return d.bookings[id]});
  },
  registerGuest(bid,guest){
    mutate(d=>{
      const b=d.bookings[bid],p=d.properties[b.propertyId];
      b.guest=guest;b.status="registered";
      pushNotif(d,p.ownerEmail,`${guest.name} попълни данните си за „${p.name}“ (${fmtDay(b.checkIn,"bg")} – ${fmtDay(b.checkOut,"bg")}).`,{pid:p.id,bid});
    });
  },

  messages:bid=>db.messages.filter(m=>m.bookingId===bid),
  sendMessage(bid,from,text){
    mutate(d=>{
      d.messages.push({id:uid("m"),bookingId:bid,from,text,at:new Date().toISOString(),readByOwner:from==="owner"});
      if(from==="guest"){
        const b=d.bookings[bid],p=d.properties[b.propertyId],who=b.guest?.name||"Гост";
        pushNotif(d,p.ownerEmail,`Ново съобщение от ${who} (${p.name}): ${text.length>80?text.slice(0,80)+"…":text}`,{pid:p.id,bid});
      }
    });
  },
  markRead(bid){
    if(!db.messages.some(m=>m.bookingId===bid&&!m.readByOwner))return;
    mutate(d=>{d.messages.forEach(m=>{if(m.bookingId===bid)m.readByOwner=true})});
  },
  unreadForBooking:bid=>db.messages.filter(m=>m.bookingId===bid&&!m.readByOwner).length,
  unreadForProperty(pid){return store.bookingsOf(pid).reduce((n,b)=>n+store.unreadForBooking(b.id),0)},

  notificationsOf:email=>db.notifications.filter(n=>n.ownerEmail===email).sort((a,b)=>a.at<b.at?1:-1),
  markNotifsRead(email){if(db.notifications.some(n=>n.ownerEmail===email&&!n.read))mutate(d=>{d.notifications.forEach(n=>{if(n.ownerEmail===email)n.read=true})})},

  async checkPublicRecords(address,legalName){
    await new Promise(r=>setTimeout(r,900));
    const rec=PUBLIC_RECORDS.find(r=>norm(r.address)===norm(address));
    if(!rec)return{ownership:"not_found",checkedAt:new Date().toISOString(),source:"",doc:null};
    return{ownership:namesMatch(legalName,rec.owner)?"matched":"mismatch",checkedAt:new Date().toISOString(),source:rec.source,doc:null};
  },

  async doorCodeFor(bid){
    const b=db.bookings[bid];if(!b)return null;
    const p=db.properties[b.propertyId];
    const start=new Date(`${b.checkIn}T${p.info.checkIn||"00:00"}`),end=new Date(`${b.checkOut}T${p.info.checkOut||"23:59"}`),now=new Date();
    return now>=start&&now<=end&&p.secret.doorCode?p.secret.doorCode:null;
  }
};

function pushNotif(d,ownerEmail,text,meta){
  const o=d.owners[ownerEmail];
  d.notifications.push({id:uid("n"),ownerEmail,text,...meta,at:new Date().toISOString(),read:false,email:!!o?.prefs?.email});
}
