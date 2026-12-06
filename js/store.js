/* Supabase-backed store. Screens read from the in-memory cache `db`; loaders fill it and realtime keeps it fresh.
   Hosts and guests use separate auth sessions (storage keys) so one browser can run a host tab and a guest tab side by side. */
const cfg=window.TAPSTAY_CONFIG||{};
const backendReady=!!(cfg.supabaseUrl&&cfg.supabaseAnonKey&&window.supabase)&&!/YOUR[-_]/.test(cfg.supabaseUrl+cfg.supabaseAnonKey);
const mkClient=(key,detect)=>window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{storageKey:key,detectSessionInUrl:detect,persistSession:true,autoRefreshToken:true}});
const sbHost=backendReady?mkClient("tapstay-host",true):null;
const sbGuest=backendReady?mkClient("tapstay-guest",false):null;

let db={profile:null,properties:{},bookings:{},messages:[],notifications:[]};
let channel=null;

function must({data,error}){if(error)throw new Error(error.message);return data}

const mapProperty=r=>({
  id:r.id,ownerId:r.owner_id,name:r.name,address:r.address,legalName:r.legal_name,defaultLang:r.default_lang,timezone:r.timezone,
  coverUrl:r.cover_url||"",signId:r.sign_id,info:r.info,sections:r.sections,notes:r.notes||[],content:r.content||{},theme:r.theme,airbnb:r.airbnb,createdAt:r.created_at,
  secret:{doorCode:r.property_secrets?.door_code||""},
  verification:r.property_verifications?{ownership:r.property_verifications.ownership,checkedAt:r.property_verifications.checked_at,source:r.property_verifications.source,
    doc:r.property_verifications.doc_name?{name:r.property_verifications.doc_name,size:r.property_verifications.doc_size,uploadedAt:r.property_verifications.uploaded_at}:null,
    reviewedAt:r.property_verifications.reviewed_at}:{ownership:"not_found"}
});
const mapBooking=r=>({id:r.id,propertyId:r.property_id,code:r.code,label:r.label,checkIn:r.check_in,checkOut:r.check_out,status:r.status,guest:r.guest,createdAt:r.created_at});
const mapMessage=r=>({id:r.id,bookingId:r.booking_id,from:r.sender,text:r.body,at:r.created_at,readByOwner:r.read_by_owner});
const mapNotif=r=>({id:r.id,text:r.text,kind:r.kind,params:r.params||{},pid:r.property_id,bid:r.booking_id,at:r.created_at,read:r.read,email:r.email});
const PROP_COLS={name:"name",defaultLang:"default_lang",info:"info",sections:"sections",notes:"notes",content:"content",theme:"theme",airbnb:"airbnb",coverUrl:"cover_url"};
const PHOTO_BUCKET="property-photos";

/* Phone photos are often 4–8 MB; scale to at most 1600 px and re-encode as JPEG before upload. */
async function shrinkImage(file,max=1600){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw new Error("bad_type");
  const bmp=await createImageBitmap(file);
  const scale=Math.min(1,max/Math.max(bmp.width,bmp.height));
  if(scale===1&&file.size<=1.5e6)return file;
  const c=document.createElement("canvas");c.width=Math.round(bmp.width*scale);c.height=Math.round(bmp.height*scale);
  c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
  return new Promise((res,rej)=>c.toBlob(b=>b?res(new File([b],"cover.jpg",{type:"image/jpeg"})):rej(new Error("bad_type")),"image/jpeg",0.85));
}
const photoPath=url=>url&&url.split(`/${PHOTO_BUCKET}/`)[1];

const store={
  /* ---------- host auth ---------- */
  async hostSession(){const s=(await sbHost.auth.getSession()).data.session;return s&&!s.user.is_anonymous?s:null},
  async sendLoginLink(email,name){
    must(await sbHost.auth.signInWithOtp({email,options:{emailRedirectTo:baseUrl(),shouldCreateUser:true,data:name?{name}:undefined}}));
  },
  async signOutHost(){await sbHost.auth.signOut();db={profile:null,properties:{},bookings:{},messages:[],notifications:[]};store.unsubscribe()},

  /* ---------- host data ---------- */
  async loadOwner(){
    const [prof,props,books,msgs,notifs,reqs]=await Promise.all([
      sbHost.from("profiles").select("*").single(),
      sbHost.from("properties").select("*,property_secrets(door_code),property_verifications(*)").order("created_at"),
      sbHost.from("bookings").select("*"),
      sbHost.from("messages").select("*").order("created_at"),
      sbHost.from("notifications").select("*").order("created_at",{ascending:false}).limit(50),
      sbHost.from("plan_requests").select("status").eq("status","open").limit(1)
    ]);
    const p=must(prof);
    db={profile:{id:p.id,email:p.email,name:p.name,plan:p.plan==="pro"?"pro":"basic",upgradePending:must(reqs).length>0,prefs:{email:p.email_notifications,lang:p.lang}},
      properties:Object.fromEntries(must(props).map(r=>[r.id,mapProperty(r)])),
      bookings:Object.fromEntries(must(books).map(r=>[r.id,mapBooking(r)])),
      messages:must(msgs).map(mapMessage),
      notifications:must(notifs).map(mapNotif)};
  },
  owner:()=>db.profile,
  isPro:()=>db.profile?.plan==="pro",
  canAddProperty:()=>db.profile?.plan==="pro"||Object.keys(db.properties).length<1,
  async requestUpgrade(){must(await sbHost.rpc("request_upgrade"));db.profile.upgradePending=true},
  async uploadCover(pid,file){
    const img=await shrinkImage(file);
    const ext={"image/png":"png","image/webp":"webp"}[img.type]||"jpg";
    const path=`${db.profile.id}/${pid}/cover-${Date.now()}.${ext}`;
    must(await sbHost.storage.from(PHOTO_BUCKET).upload(path,img,{contentType:img.type,upsert:false}));
    const url=sbHost.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
    const old=db.properties[pid].coverUrl;
    await store.updateProperty(pid,{coverUrl:url});
    if(old)sbHost.storage.from(PHOTO_BUCKET).remove([photoPath(old)]).then(()=>{});
  },
  async removeCover(pid){
    const old=db.properties[pid].coverUrl;
    await store.updateProperty(pid,{coverUrl:null});
    db.properties[pid].coverUrl="";
    if(old)sbHost.storage.from(PHOTO_BUCKET).remove([photoPath(old)]).then(()=>{});
  },
  async setOwnerPref(k,v){
    const col={email:"email_notifications",lang:"lang"}[k];if(!col)return;
    must(await sbHost.from("profiles").update({[col]:v}).eq("id",db.profile.id));db.profile.prefs[k]=v;
  },

  propertiesOf:()=>Object.values(db.properties).sort((a,b)=>a.createdAt<b.createdAt?-1:1),
  property:id=>db.properties[id],
  async createProperty({name,address,legalName,lang}){
    const id=must(await sbHost.rpc("create_property",{p_name:name,p_address:address,p_legal_name:legalName,p_lang:lang,p_timezone:Intl.DateTimeFormat().resolvedOptions().timeZone}));
    await store.reloadProperty(id);return db.properties[id];
  },
  async reloadProperty(id){
    db.properties[id]=mapProperty(must(await sbHost.from("properties").select("*,property_secrets(door_code),property_verifications(*)").eq("id",id).single()));
  },
  async updateProperty(id,patch){
    const row={};for(const k in patch)if(PROP_COLS[k])row[PROP_COLS[k]]=patch[k];
    if(Object.keys(row).length)must(await sbHost.from("properties").update(row).eq("id",id));
    if(patch.secret)must(await sbHost.from("property_secrets").update({door_code:patch.secret.doorCode}).eq("property_id",id));
    Object.assign(db.properties[id],patch);
  },
  async editProperty(id,fn){
    const before=db.properties[id],copy=structuredClone(before);fn(copy);
    const patch={};
    for(const k of [...Object.keys(PROP_COLS),"secret"])if(JSON.stringify(copy[k])!==JSON.stringify(before[k]))patch[k]=copy[k];
    await store.updateProperty(id,patch);
  },
  /* Asks the ai-fill function for a draft page or translations. Throws Error(code), e.g. "not_configured". */
  async aiFill(body){
    const {data,error}=await sbHost.functions.invoke("ai-fill",{body});
    if(error){const j=await error.context?.json?.().catch(()=>null);throw new Error(j?.error||"ai_failed")}
    return data;
  },
  async uploadOwnershipDoc(pid,file){
    const uid=(await sbHost.auth.getUser()).data.user.id;
    const path=`${uid}/${pid}/${Date.now()}-${file.name.replace(/[^\w.-]+/g,"_").slice(-80)}`;
    must(await sbHost.storage.from("ownership-docs").upload(path,file,{contentType:file.type,upsert:false}));
    must(await sbHost.rpc("submit_ownership_doc",{p_property:pid,p_path:path,p_name:file.name,p_size:file.size}));
    await store.reloadProperty(pid);
  },

  bookingsOf:pid=>Object.values(db.bookings).filter(b=>b.propertyId===pid).sort((a,b)=>a.checkIn<b.checkIn?1:-1),
  booking:id=>db.bookings[id],
  async createBooking(pid,{checkIn,checkOut,label}){
    const r=mapBooking(must(await sbHost.from("bookings").insert({property_id:pid,check_in:checkIn,check_out:checkOut,label:label||""}).select().single()));
    db.bookings[r.id]=r;return r;
  },

  messages:bid=>db.messages.filter(m=>m.bookingId===bid),
  async sendMessage(bid,from,text){
    const client=from==="owner"?sbHost:sbGuest;
    const r=mapMessage(must(await client.from("messages").insert({booking_id:bid,sender:from,body:text}).select().single()));
    if(!db.messages.some(m=>m.id===r.id))db.messages.push(r);
  },
  markRead(bid){
    if(!db.messages.some(m=>m.bookingId===bid&&!m.readByOwner))return;
    db.messages.forEach(m=>{if(m.bookingId===bid)m.readByOwner=true});
    sbHost.rpc("mark_read",{p_booking:bid}).then(()=>{});
  },
  unreadForBooking:bid=>db.messages.filter(m=>m.bookingId===bid&&m.from==="guest"&&!m.readByOwner).length,
  unreadForProperty(pid){return store.bookingsOf(pid).reduce((n,b)=>n+store.unreadForBooking(b.id),0)},

  notificationsOf:()=>db.notifications,
  markNotifsRead(){
    if(!db.notifications.some(n=>!n.read))return;
    db.notifications.forEach(n=>{n.read=true});
    sbHost.rpc("mark_notifications_read").then(()=>{});
  },

  /* ---------- guests ---------- */
  async claimBooking(code){
    let s=(await sbGuest.auth.getSession()).data.session;
    if(!s)must(await sbGuest.auth.signInAnonymously());
    return must(await sbGuest.rpc("claim_booking",{p_code:code}));
  },
  async loadGuest(bid){
    const [page,msgs]=await Promise.all([sbGuest.rpc("guest_page",{p_booking:bid}),sbGuest.from("messages").select("*").eq("booking_id",bid).order("created_at")]);
    const g=must(page);
    const p=g.property;
    db.properties={[p.id]:{...p,verification:{ownership:p.verified?"matched":"none"},secret:{doorCode:p.hasDoorCode?"•":""}}};
    db.bookings={[g.booking.id]:{...g.booking,propertyId:p.id}};
    db.messages=must(msgs).map(mapMessage);
  },
  async registerGuest(bid,guest){
    must(await sbGuest.rpc("register_guest",{p_booking:bid,p_name:guest.name,p_email:guest.email,p_phone:guest.phone,p_guests:guest.guests,p_lang:state.lang}));
    await store.loadGuest(bid);
  },
  async doorCodeFor(bid){return must(await sbGuest.rpc("door_code",{p_booking:bid}))},

  /* ---------- realtime ---------- */
  unsubscribe(){if(channel){channel.client.removeChannel(channel.ch);channel=null}},
  subscribeOwner(onChange){
    store.unsubscribe();
    const ch=sbHost.channel("owner")
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},({new:r})=>{if(!db.messages.some(m=>m.id===r.id))db.messages.push(mapMessage(r));onChange("message")})
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications"},({new:r})=>{db.notifications.unshift(mapNotif(r));onChange("notification",mapNotif(r))})
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"bookings"},({new:r})=>{if(db.bookings[r.id]){db.bookings[r.id]=mapBooking(r);onChange("booking")}})
      .subscribe();
    channel={client:sbHost,ch};
  },
  subscribeGuest(bid,onChange){
    store.unsubscribe();
    const ch=sbGuest.channel("guest-"+bid)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:`booking_id=eq.${bid}`},({new:r})=>{if(!db.messages.some(m=>m.id===r.id))db.messages.push(mapMessage(r));onChange("message")})
      .subscribe();
    channel={client:sbGuest,ch};
  }
};

/* Realtime needs the current access token on the socket once the session exists. */
if(backendReady){
  for(const c of [sbHost,sbGuest])c.auth.onAuthStateChange((_e,s)=>{if(s)c.realtime.setAuth(s.access_token)});
}
