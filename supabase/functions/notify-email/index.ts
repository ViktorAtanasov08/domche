// Emails a host about one notification. The database trigger sends only the notification id;
// this function loads it with the service role, sends it once, and marks it emailed — so a stray call can't send anything new.
// Secrets: RESEND_API_KEY, MAIL_FROM (e.g. "Domche <onboarding@resend.dev>").
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// The project's sb_secret_ key: SUPABASE_SECRET_KEYS is provided to every function by Supabase
// (a JSON map of key name to key); TAPSTAY_SECRET_KEY can override it. The legacy service_role JWT is disabled.
function secretKey(): string {
  const own = Deno.env.get("TAPSTAY_SECRET_KEY");
  if (own) return own;
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS") ?? "";
  try { const v = Object.values(JSON.parse(raw)).find((x) => typeof x === "string"); if (v) return v as string; } catch { /* not JSON */ }
  return raw;
}
const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey());

type Lang = { subject: string; message: string; registered: string; footer: string };
const T: Record<string, Lang> = {
  en: { subject: "Domche: new notification", message: "New message from {name} ({prop}): {text}", registered: "{name} filled in their details for “{prop}” ({from} – {to}).", footer: "Open your Domche dashboard to reply." },
  bg: { subject: "Domche: ново известие", message: "Ново съобщение от {name} ({prop}): {text}", registered: "{name} попълни данните си за „{prop}“ ({from} – {to}).", footer: "Отворете таблото си в Domche, за да отговорите." },
  de: { subject: "Domche: neue Benachrichtigung", message: "Neue Nachricht von {name} ({prop}): {text}", registered: "{name} hat die Angaben für „{prop}“ ausgefüllt ({from} – {to}).", footer: "Öffne deine Domche-Übersicht, um zu antworten." },
  es: { subject: "Domche: nueva notificación", message: "Nuevo mensaje de {name} ({prop}): {text}", registered: "{name} completó sus datos para «{prop}» ({from} – {to}).", footer: "Abre tu panel de Domche para responder." },
  fr: { subject: "Domche : nouvelle notification", message: "Nouveau message de {name} ({prop}) : {text}", registered: "{name} a rempli ses coordonnées pour « {prop} » ({from} – {to}).", footer: "Ouvrez votre tableau de bord Domche pour répondre." },
  it: { subject: "Domche: nuova notifica", message: "Nuovo messaggio da {name} ({prop}): {text}", registered: "{name} ha compilato i dati per «{prop}» ({from} – {to}).", footer: "Apri il tuo pannello Domche per rispondere." },
  pt: { subject: "Domche: nova notificação", message: "Nova mensagem de {name} ({prop}): {text}", registered: "{name} preencheu os dados para «{prop}» ({from} – {to}).", footer: "Abra o seu painel Domche para responder." },
  ru: { subject: "Domche: новое уведомление", message: "Новое сообщение от {name} ({prop}): {text}", registered: "{name} заполнил(а) данные для «{prop}» ({from} – {to}).", footer: "Откройте панель Domche, чтобы ответить." },
  zh: { subject: "Domche：新通知", message: "来自 {name} 的新消息（{prop}）：{text}", registered: "{name} 已为“{prop}”填写信息（{from} – {to}）。", footer: "打开 Domche 控制台进行回复。" },
  ar: { subject: "Domche: إشعار جديد", message: "رسالة جديدة من {name} ({prop}): {text}", registered: "ملأ {name} بياناته لـ «{prop}» ({from} – {to}).", footer: "افتح لوحة تحكم Domche للرد." },
  tr: { subject: "Domche: yeni bildirim", message: "{name} kişisinden yeni mesaj ({prop}): {text}", registered: "{name}, «{prop}» için bilgilerini doldurdu ({from} – {to}).", footer: "Yanıtlamak için Domche panelinizi açın." },
  el: { subject: "Domche: νέα ειδοποίηση", message: "Νέο μήνυμα από {name} ({prop}): {text}", registered: "Ο/Η {name} συμπλήρωσε τα στοιχεία για «{prop}» ({from} – {to}).", footer: "Ανοίξτε τον πίνακα Domche για να απαντήσετε." },
};
const fill = (s: string, p: Record<string, unknown>) => s.replace(/\{(\w+)\}/g, (_, k) => String(p?.[k] ?? ""));

Deno.serve(async (req) => {
  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== "string") return new Response("missing id", { status: 400 });

  const { data: n, error } = await admin.from("notifications").select("id,owner_id,kind,params,text,email,emailed_at").eq("id", id).maybeSingle();
  if (error) { console.error(error); return new Response("lookup failed", { status: 500 }); }
  if (!n || !n.email || n.emailed_at) return new Response("skipped");

  const { data: claimed } = await admin.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", id).is("emailed_at", null).select("id");
  if (!claimed?.length) return new Response("already sent");

  const { data: owner } = await admin.from("profiles").select("email,lang,email_notifications").eq("id", n.owner_id).maybeSingle();
  if (!owner?.email || !owner.email_notifications) return new Response("opted out");

  const t = T[owner.lang] ?? T.en;
  const line = n.kind && n.kind in t ? fill(t[n.kind as "message" | "registered"], n.params) : n.text;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("MAIL_FROM"), to: owner.email, subject: t.subject, text: `${line}\n\n${t.footer}` }),
  });
  if (!res.ok) {
    await admin.from("notifications").update({ emailed_at: null }).eq("id", id);
    return new Response(await res.text(), { status: 502 });
  }
  return new Response("sent");
});
