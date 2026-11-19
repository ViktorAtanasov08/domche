const SEED_CODE="K7Q2AB";

/* Stand-in for real land-registry lookups. Each country needs its own data source; many (e.g. the German Grundbuch) are not open to the public and need authorised or paid access. */
const PUBLIC_RECORDS=[
  {address:"Gartenstraße 12, 78462 Konstanz",owner:"Anna Becker",source:"Демо: Grundbuch (DE)"},
  {address:"ul. Shipka 34, 9000 Varna",owner:"Georgi Ivanov Petrov",source:"Демо: Имотен регистър (BG)"},
  {address:"Ermou 45, 10563 Athens",owner:"Eleni Papadopoulou",source:"Демо: Κτηματολόγιο (GR)"}
];

const SEED_CONTENT={
de:{
 name:"Ferienwohnung Seeblick", place:"Konstanz · Bodensee",
 greet:"<b>Willkommen!</b> Hier findet ihr alles für euren Aufenthalt. Bei Fragen meldet euch jederzeit im Chat. – Anna",
 photo:"Foto der Unterkunft",
 steps:[{text:"Schlüsselbox links neben der Haustür.",photo:"Foto: Haustür mit Schlüsselbox"},{text:"Code eingeben: ",door:true},{text:"2. OG, Wohnungstür rechts. Schlüssel beim Abreisen zurück in die Box."}],
 parkV:"Stellplatz Nr. 7 im Hof, Einfahrt Gartenstraße",
 appl:[["Waschmaschine",["Programm „Baumwolle 40°“, dauert ca. 2 Std.","Waschmittel im Schrank unter der Spüle.","Tür erst 2 Min. nach Programmende öffnen."]],["Geschirrspüler",["Tabs liegen unter der Spüle.","Programm „Eco“ starten, Tür fest schließen."]],["Klimaanlage",["Fernbedienung in der Nachttischschublade.","22 °C reichen, Fenster dabei schließen."]],["Warmwasser",["Der Boiler braucht nach zwei Duschen ca. 20 Min."]],["Fernseher",["Taste „Input“ → HDMI 1 für Streaming.","Eigenes Konto nutzen und bei Abreise abmelden."]]],
 where:[["Sicherungskasten","Flur, hinter der Garderobe"],["Hauptwasserhahn","Bad, unter dem Waschbecken"],["Feuerlöscher","Küche, neben der Tür"],["Erste-Hilfe-Kasten","Bad, Spiegelschrank"]],
 rules:["Ruhezeit 22:00–7:00 Uhr.","Rauchen nur auf dem Balkon.","Keine Partys oder zusätzliche Übernachtungsgäste.","Haustiere nur nach Absprache."],
 waste:[["#7a7a7a","Restmüll","graue Tonne im Hof"],["#8a5a2b","Bio","braune Tonne: Essensreste"],["#e3c12b","Gelber Sack","Verpackungen, Dosen"],["#2f6db3","Papier","blaue Tonne"],["#3d8f5a","Glas","Container an der Ecke, Mo–Sa 7–20 Uhr"]],
 sos:[["112","Feuerwehr & Rettung"],["110","Polizei"],["116 117","Ärztl. Bereitschaft"]],
 tips:[["Bäckerei","Bäckerei Hohenegger","3 Min. zu Fuß. Laugenbrezel ab 6:30 Uhr."],["Essen","Brauhaus Johann Albrecht","Eigenes Bier, Terrasse am Hafen."],["Baden","Strandbad Horn","15 Min. mit dem Rad, flacher Einstieg."],["Ausflug","Insel Mainau","Bus 4 ab Bahnhof, ca. 25 Min."]]
},
en:{
 name:"Ferienwohnung Seeblick", place:"Konstanz · Lake Constance",
 greet:"<b>Welcome!</b> Everything you need for your stay is right here. Message me any time in the chat. – Anna",
 photo:"Photo of the apartment",
 steps:[{text:"Key box to the left of the front door.",photo:"Photo: front door with key box"},{text:"Enter the code: ",door:true},{text:"2nd floor, door on the right. Put the key back in the box when you leave."}],
 parkV:"Space no. 7 in the courtyard, entrance on Gartenstraße",
 appl:[["Washing machine",["Program “Cotton 40°”, takes about 2 hours.","Detergent is in the cupboard under the sink.","Wait 2 min after the program ends before opening."]],["Dishwasher",["Tablets are under the sink.","Start the “Eco” program and close the door firmly."]],["Air conditioning",["Remote is in the bedside drawer.","22 °C is plenty; keep windows closed."]],["Hot water",["The boiler needs about 20 min after two showers."]],["TV",["Press “Input” → HDMI 1 for streaming.","Use your own account and sign out when you leave."]]],
 where:[["Fuse box","Hallway, behind the coat rack"],["Main water valve","Bathroom, under the sink"],["Fire extinguisher","Kitchen, next to the door"],["First aid kit","Bathroom, mirror cabinet"]],
 rules:["Quiet hours 22:00–7:00.","Smoking only on the balcony.","No parties or extra overnight guests.","Pets only by arrangement."],
 waste:[["#7a7a7a","General waste","grey bin in the courtyard"],["#8a5a2b","Organic","brown bin: food scraps"],["#e3c12b","Yellow bag","packaging, cans"],["#2f6db3","Paper","blue bin"],["#3d8f5a","Glass","container at the corner, Mon–Sat 7–20"]],
 sos:[["112","Fire & ambulance"],["110","Police"],["116 117","On-call doctor"]],
 tips:[["Bakery","Bäckerei Hohenegger","3 min walk. Pretzels from 6:30."],["Food","Brauhaus Johann Albrecht","House-brewed beer, terrace by the harbour."],["Swim","Strandbad Horn","15 min by bike, shallow entry."],["Day trip","Mainau Island","Bus 4 from the station, about 25 min."]]
}};

const ALL_SECTIONS={wifi:true,contact:true,arrive:true,appl:true,notes:true,where:true,rules:true,tips:true,chat:true};

function emptyContent(name,place){return{name,place,greet:"",photo:"",steps:[],parkV:"",appl:[],where:[],rules:[],waste:[],sos:[["112","112"]],tips:[]}}

function buildSeed(){
  const now=new Date().toISOString();
  const ago=m=>new Date(Date.now()-m*60000).toISOString();
  return {
    version:1,
    owners:{"anna@example.com":{email:"anna@example.com",name:"Anna Becker",prefs:{email:true},createdAt:now}},
    properties:{
      p_seeblick:{
        id:"p_seeblick",ownerEmail:"anna@example.com",name:"Ferienwohnung Seeblick",address:"Gartenstraße 12, 78462 Konstanz",legalName:"Anna Becker",
        defaultLang:"de",plan:"pro",signId:"K7Q2-9F",
        info:{hostName:"Anna",phone:"+49 151 2345 6789",wa:"4915123456789",ssid:"Seeblick-Gast",pass:"Bodensee2026!",checkIn:"15:00",checkOut:"10:00"},
        secret:{doorCode:"4821"},
        sections:{...ALL_SECTIONS},
        notes:[{id:"n_coffee",title:"Kaffeemaschine (Anleitung nur auf Italienisch)",body:"Wassertank hinten links füllen.\nTaste mit einer Tasse = Espresso, zwei Tassen = doppelter Espresso.\n„Vapore“ ist der Milchschaum-Hebel rechts. Entkalken ist nicht nötig."}],
        verification:{ownership:"matched",checkedAt:ago(60*24*5),source:"Демо: Grundbuch (DE)",doc:null},
        airbnb:{listingUrl:"",status:"none"},
        theme:null,
        content:structuredClone(SEED_CONTENT),
        createdAt:ago(60*24*5)
      },
      p_altstadt:{
        id:"p_altstadt",ownerEmail:"anna@example.com",name:"Altstadt Studio",address:"Rosgartenstraße 5, 78462 Konstanz",legalName:"Anna Becker",
        defaultLang:"en",plan:"basic",signId:"M3X8-2D",
        info:{hostName:"Anna",phone:"+49 151 2345 6789",wa:"4915123456789",ssid:"Altstadt-Studio",pass:"Rheinbruecke!",checkIn:"16:00",checkOut:"11:00"},
        secret:{doorCode:"1937"},
        sections:{...ALL_SECTIONS},
        notes:[],
        verification:{ownership:"pending_review",checkedAt:ago(60*24),source:"",doc:{name:"Grundbuchauszug_geschwaerzt.pdf",size:482113,uploadedAt:ago(60*20)}},
        airbnb:{listingUrl:"",status:"none"},
        theme:null,
        content:{en:{...emptyContent("Altstadt Studio","Konstanz · Old Town"),greet:"<b>Hi!</b> Glad you're here. – Anna",rules:["Quiet hours 22:00–7:00."],sos:[["112","Fire & ambulance"],["110","Police"]]}},
        createdAt:ago(60*24)
      }
    },
    bookings:{
      b_seed:{id:"b_seed",propertyId:"p_seeblick",code:SEED_CODE,label:"",checkIn:dayIso(-1),checkOut:dayIso(2),status:"registered",
        guest:{name:"Max Müller",email:"max@example.com",phone:"+49 170 0000000",guests:2},createdAt:ago(60*24*3)}
    },
    messages:[
      {id:"m1",bookingId:"b_seed",from:"guest",text:"Hallo Anna, wir kommen gegen 16 Uhr an.",at:ago(60*26),readByOwner:true},
      {id:"m2",bookingId:"b_seed",from:"owner",text:"Perfekt, bis dann! Den Türcode findet ihr auf der Seite.",at:ago(60*25),readByOwner:true}
    ],
    notifications:[]
  };
}
