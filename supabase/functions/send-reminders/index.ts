// Sends guest reminders: the evening before check-in (from 17:00) and the morning of check-out (from 08:00),
// in each property's time zone. Called hourly by pg_cron (migration 0007). Each reminder is claimed in the
// database before it is sent, so repeated or overlapping calls never send twice.
// Only properties whose host switched reminders on (info.reminders = true) and registered guests get them.
// Each reminder is posted in the booking's chat, and emailed when the guest gave an email address.
// Secrets: RESEND_API_KEY, MAIL_FROM (optional: without them only the chat message is posted). SITE_URL (optional).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

function secretKey(): string {
  const own = Deno.env.get("TAPSTAY_SECRET_KEY");
  if (own) return own;
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS") ?? "";
  try { const v = Object.values(JSON.parse(raw)).find((x) => typeof x === "string"); if (v) return v as string; } catch { /* not JSON */ }
  return raw;
}
const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false } });
const SITE = (Deno.env.get("SITE_URL") ?? "https://tap-stay.rough-lab-a334.workers.dev").replace(/\/$/, "");

type T = { aSubj: string; aBody: string; inTime: string; cSubj: string; cBody: string; outTime: string };
// {name} guest's first name, {prop} listing name, {time} sentence about the time, {link} guest page.
const TEXT: Record<string, T> = {
  en: { aSubj: "Your stay at {prop} starts tomorrow", aBody: "Hi {name}! Your stay at {prop} starts tomorrow. {time} Directions, Wi‑Fi and the door code are on your guest page: {link}\nSafe travels!", inTime: "Check-in is from {t}.",
        cSubj: "Check-out today at {prop}", cBody: "Good morning {name}! Today is check-out day. {time} The check-out steps are on your guest page: {link}\nThank you for staying with us, and have a safe trip!", outTime: "Please check out by {t}." },
  bg: { aSubj: "Престоят ви в {prop} започва утре", aBody: "Здравейте, {name}! Престоят ви в {prop} започва утре. {time} Как да стигнете, Wi‑Fi и кодът за вратата са на страницата ви за гости: {link}\nПриятен път!", inTime: "Настаняване от {t}.",
        cSubj: "Напускане днес – {prop}", cBody: "Добро утро, {name}! Днес е денят за напускане. {time} Стъпките за напускане са на страницата ви за гости: {link}\nБлагодарим, че бяхте при нас, и приятен път!", outTime: "Моля, освободете жилището до {t}." },
  de: { aSubj: "Dein Aufenthalt in {prop} beginnt morgen", aBody: "Hallo {name}! Dein Aufenthalt in {prop} beginnt morgen. {time} Anfahrt, WLAN und Türcode findest du auf deiner Gästeseite: {link}\nGute Reise!", inTime: "Check-in ab {t} Uhr.",
        cSubj: "Heute Check-out – {prop}", cBody: "Guten Morgen {name}! Heute ist Abreisetag. {time} Die Schritte zum Check-out stehen auf deiner Gästeseite: {link}\nDanke für deinen Aufenthalt und gute Heimreise!", outTime: "Bitte checke bis {t} Uhr aus." },
  es: { aSubj: "Tu estancia en {prop} empieza mañana", aBody: "¡Hola, {name}! Tu estancia en {prop} empieza mañana. {time} Cómo llegar, el Wi‑Fi y el código de la puerta están en tu página de huésped: {link}\n¡Buen viaje!", inTime: "La llegada es a partir de las {t}.",
        cSubj: "Hoy es tu salida de {prop}", cBody: "¡Buenos días, {name}! Hoy es el día de salida. {time} Los pasos para la salida están en tu página de huésped: {link}\n¡Gracias por alojarte con nosotros y buen viaje!", outTime: "Por favor, deja el alojamiento antes de las {t}." },
  fr: { aSubj: "Votre séjour à {prop} commence demain", aBody: "Bonjour {name} ! Votre séjour à {prop} commence demain. {time} L'itinéraire, le Wi‑Fi et le code de la porte sont sur votre page invité : {link}\nBon voyage !", inTime: "L'arrivée est possible à partir de {t}.",
        cSubj: "Départ aujourd'hui – {prop}", cBody: "Bonjour {name} ! C'est le jour du départ. {time} Les étapes du départ sont sur votre page invité : {link}\nMerci pour votre séjour et bon retour !", outTime: "Merci de libérer le logement avant {t}." },
  it: { aSubj: "Il tuo soggiorno a {prop} inizia domani", aBody: "Ciao {name}! Il tuo soggiorno a {prop} inizia domani. {time} Indicazioni, Wi‑Fi e codice della porta sono nella tua pagina ospite: {link}\nBuon viaggio!", inTime: "Il check-in è dalle {t}.",
        cSubj: "Check-out oggi – {prop}", cBody: "Buongiorno {name}! Oggi è il giorno del check-out. {time} I passaggi per il check-out sono nella tua pagina ospite: {link}\nGrazie per aver soggiornato da noi e buon viaggio!", outTime: "Per favore, lascia l'alloggio entro le {t}." },
  pt: { aSubj: "A sua estadia em {prop} começa amanhã", aBody: "Olá, {name}! A sua estadia em {prop} começa amanhã. {time} Como chegar, o Wi‑Fi e o código da porta estão na sua página de hóspede: {link}\nBoa viagem!", inTime: "O check-in é a partir das {t}.",
        cSubj: "Check-out hoje – {prop}", cBody: "Bom dia, {name}! Hoje é o dia do check-out. {time} Os passos para o check-out estão na sua página de hóspede: {link}\nObrigado pela sua estadia e boa viagem!", outTime: "Por favor, faça o check-out até às {t}." },
  ru: { aSubj: "Ваше проживание в {prop} начинается завтра", aBody: "Здравствуйте, {name}! Ваше проживание в {prop} начинается завтра. {time} Как добраться, Wi‑Fi и код двери — на вашей странице гостя: {link}\nХорошей дороги!", inTime: "Заселение с {t}.",
        cSubj: "Сегодня выезд — {prop}", cBody: "Доброе утро, {name}! Сегодня день выезда. {time} Что сделать перед выездом — на вашей странице гостя: {link}\nСпасибо, что остановились у нас, и счастливого пути!", outTime: "Пожалуйста, освободите жильё до {t}." },
  zh: { aSubj: "您在 {prop} 的入住将于明天开始", aBody: "{name}，您好！您在 {prop} 的入住将于明天开始。{time}路线、Wi‑Fi 和门锁密码都在您的住客页面：{link}\n祝您旅途愉快！", inTime: "入住时间为 {t} 起。",
        cSubj: "今天退房 – {prop}", cBody: "{name}，早上好！今天是退房日。{time}退房步骤请见您的住客页面：{link}\n感谢您的入住，祝您一路平安！", outTime: "请在 {t} 前退房。" },
  ar: { aSubj: "تبدأ إقامتك في {prop} غدًا", aBody: "مرحبًا {name}! تبدأ إقامتك في {prop} غدًا. {time} الاتجاهات وشبكة Wi‑Fi ورمز الباب موجودة في صفحة الضيف: {link}\nرحلة آمنة!", inTime: "تسجيل الوصول من الساعة {t}.",
        cSubj: "المغادرة اليوم – {prop}", cBody: "صباح الخير {name}! اليوم هو يوم المغادرة. {time} خطوات المغادرة موجودة في صفحة الضيف: {link}\nشكرًا لإقامتك معنا، ورحلة سعيدة!", outTime: "يُرجى المغادرة قبل الساعة {t}." },
  tr: { aSubj: "{prop} konaklamanız yarın başlıyor", aBody: "Merhaba {name}! {prop} konaklamanız yarın başlıyor. {time} Yol tarifi, Wi‑Fi ve kapı kodu misafir sayfanızda: {link}\nİyi yolculuklar!", inTime: "Giriş saati {t} itibarıyla.",
        cSubj: "Bugün çıkış günü – {prop}", cBody: "Günaydın {name}! Bugün çıkış günü. {time} Çıkış adımları misafir sayfanızda: {link}\nBizi tercih ettiğiniz için teşekkürler, iyi yolculuklar!", outTime: "Lütfen saat {t}'e kadar çıkış yapın." },
  el: { aSubj: "Η διαμονή σας στο {prop} ξεκινά αύριο", aBody: "Γεια σας {name}! Η διαμονή σας στο {prop} ξεκινά αύριο. {time} Οδηγίες, Wi‑Fi και ο κωδικός της πόρτας είναι στη σελίδα επισκέπτη: {link}\nΚαλό ταξίδι!", inTime: "Η άφιξη είναι από τις {t}.",
        cSubj: "Αναχώρηση σήμερα – {prop}", cBody: "Καλημέρα {name}! Σήμερα είναι η μέρα της αναχώρησης. {time} Τα βήματα για την αναχώρηση είναι στη σελίδα επισκέπτη: {link}\nΕυχαριστούμε που μείνατε μαζί μας, καλό ταξίδι!", outTime: "Παρακαλούμε αναχωρήστε έως τις {t}." },
};
const fill = (s: string, p: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => p[k] ?? "");

// Local date (YYYY-MM-DD) and hour in a time zone, plus the next day's date.
function localNow(tz: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date());
  const g = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  const today = `${g("year")}-${g("month")}-${g("day")}`;
  const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1);
  return { today, tomorrow: d.toISOString().slice(0, 10), hour: Number(g("hour")) };
}
const validTz = (tz: string) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return tz; } catch { return "UTC"; } };

async function email(to: string, subject: string, text: string) {
  const key = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("MAIL_FROM");
  if (!key || !from || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return "skipped";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, text }),
  });
  if (!res.ok) { console.error("email failed", res.status, await res.text()); return "failed"; }
  return "sent";
}

Deno.serve(async () => {
  // Wide UTC window; the exact day is checked per property time zone below.
  const from = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10), to = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const { data: rows, error } = await admin.from("bookings")
    .select("id,code,check_in,check_out,guest,reminded_arrival_at,reminded_checkout_at,properties(owner_id,name,default_lang,timezone,info,content)")
    .eq("status", "registered").or(`and(check_in.gte.${from},check_in.lte.${to}),and(check_out.gte.${from},check_out.lte.${to})`);
  if (error) { console.error(error); return new Response("lookup failed", { status: 500 }); }

  const done: string[] = [];
  for (const b of rows ?? []) {
    const p: any = b.properties;
    if (!p?.info?.reminders) continue;
    const { today, tomorrow, hour } = localNow(validTz(p.timezone || "UTC"));
    const kind = !b.reminded_arrival_at && b.check_in === tomorrow && hour >= 17 ? "arrival"
      : !b.reminded_checkout_at && b.check_out === today && hour >= 8 && hour < 14 ? "checkout" : null;
    if (!kind) continue;

    // Claim it first so a second run can't send the same reminder.
    const col = kind === "arrival" ? "reminded_arrival_at" : "reminded_checkout_at";
    const { data: claimed } = await admin.from("bookings").update({ [col]: new Date().toISOString() }).eq("id", b.id).is(col, null).select("id");
    if (!claimed?.length) continue;

    const g: any = b.guest ?? {};
    const lang = TEXT[g.lang] ? g.lang : TEXT[p.default_lang] ? p.default_lang : "en";
    const t = TEXT[lang], c = p.content?.[lang] ?? p.content?.[p.default_lang] ?? {};
    const time = kind === "arrival" ? (p.info.checkIn ? fill(t.inTime, { t: p.info.checkIn }) : "") : (p.info.checkOut ? fill(t.outTime, { t: p.info.checkOut }) : "");
    const params = { name: String(g.name ?? "").trim().split(/\s+/)[0] || "", prop: c.name || p.name, time, link: `${SITE}/?b=${encodeURIComponent(b.code)}` };
    const subject = fill(kind === "arrival" ? t.aSubj : t.cSubj, params);
    const body = fill(kind === "arrival" ? t.aBody : t.cBody, params).replace(/ {2,}/g, " ");

    // In the chat as the host, already read by the host (it's their own automatic message).
    const { error: msgErr } = await admin.from("messages").insert({ booking_id: b.id, sender: "owner", sender_id: p.owner_id, body: body.slice(0, 2000), read_by_owner: true });
    if (msgErr) console.error("chat message failed", msgErr);
    const mail = g.email ? await email(g.email, subject, body) : "skipped";
    done.push(`${b.id}:${kind}:chat=${msgErr ? "failed" : "ok"}:email=${mail}`);
  }
  return new Response(JSON.stringify({ checked: rows?.length ?? 0, sent: done }), { headers: { "Content-Type": "application/json" } });
});
