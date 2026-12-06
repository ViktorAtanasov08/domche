// Turns a host's own notes (pasted text, a PDF or a photo) into a draft guest page, translates a page,
// or drafts a chat reply to a guest.
// Nothing is saved here: the draft goes back to the dashboard, where the host checks and edits it.
// The door code is never filled in by the AI; the host types it in.
// Secret: ANTHROPIC_API_KEY.
import Anthropic from "npm:@anthropic-ai/sdk@1.17.0";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const MODEL = "claude-opus-5-5";
const LANGS: Record<string, string> = {
  en: "English", bg: "Bulgarian", de: "German", es: "Spanish", fr: "French", it: "Italian",
  pt: "Portuguese", ru: "Russian", zh: "Chinese (Simplified)", ar: "Arabic", tr: "Turkish", el: "Greek",
};
const MAX_TEXT = 20000, MAX_FILE_B64 = 7_000_000; // about 5 MB
const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const str = { type: "string" };
const strs = { type: "array", items: str };
const obj = (props: Record<string, unknown>) =>
  ({ type: "object", properties: props, required: Object.keys(props), additionalProperties: false });

const CONTENT = obj({
  name: str, place: str, greet: str, parkV: str,
  steps: { type: "array", items: obj({ text: str, door: { type: "boolean" } }) },
  appl: { type: "array", items: obj({ name: str, steps: strs }) },
  where: { type: "array", items: obj({ item: str, place: str }) },
  rules: strs,
  sos: { type: "array", items: obj({ name: str, number: str }) },
  tips: { type: "array", items: obj({ kind: str, name: str, desc: str }) },
});
const EXTRACT = obj({
  info: obj({ hostName: str, phone: str, ssid: str, pass: str, checkIn: str, checkOut: str }),
  content: CONTENT,
});

const EXTRACT_PROMPT = `You fill in a guest page for a short-term rental from the host's own notes.
Write every text field in {LANG}, in the host's voice: short, friendly, practical. Use only facts from the notes. Leave a field empty ("" or []) when the notes don't cover it; never invent Wi-Fi details, phone numbers, times, places or rules.

Fields:
- info.hostName, info.phone: the host's first name and phone number as written.
- info.ssid, info.pass: Wi-Fi network name and password exactly as written.
- info.checkIn, info.checkOut: times as 24-hour "HH:MM", or "".
- content.name: a short listing name. content.place: area and city.
- content.greet: one or two welcoming sentences. <b>…</b> may mark one key phrase in bold; no other markup.
- content.parkV: one line about parking.
- content.steps: how to get in, in order, one short step each. Set door=true on the step where the guest uses the door or key-box code.
- content.appl: appliances with how-to steps (washing machine, AC, TV, oven...).
- content.where: where things are (towels, iron, first-aid kit, fuse box...).
- content.rules: house rules, one per item. Include check-out instructions here.
- content.sos: emergency and useful numbers (name and number).
- content.tips: local recommendations; kind is one word such as Food, Coffee, Beach, Shop, Sight.

The door or key-box code itself must never appear in any field. If the notes contain it, write "the door code" in its place; the guest page shows the real code only during the stay.`;

const REPLY_PROMPT = `You draft a chat reply for the host of a short-term rental. The host reads it, edits it and sends it.
- Write in the language of the guest's most recent message.
- Keep it short, warm and practical, like a good host texting: usually one to four sentences, no subject line, no sign-off unless the host's name is given.
- Answer only from the property information and the conversation. If the answer isn't there, don't guess: write a short placeholder in [square brackets] for the host to fill in, such as [parking spot number].
- The door code is not in your information. If the guest asks for it, say it appears on their guest page (Arrival section) during their stay.
- Don't promise refunds, discounts, early check-in or late check-out unless the information says so; leave a [bracket] for the host instead.
- Return only the reply text.`;
const REPLY = obj({ reply: str });

const TRANSLATE_PROMPT = `Translate this guest page for a short-term rental into {LANG}. Keep the meaning, tone and structure exactly; translate every text field. Do not translate Wi-Fi names, phone numbers, addresses or brand names. Keep <b>…</b> tags in place. Keep each step's door value unchanged.`;

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
// The project's sb_secret_ key: SUPABASE_SECRET_KEYS is provided to every function by Supabase
// (a JSON map of key name to key); TAPSTAY_SECRET_KEY can override it. The legacy service_role JWT is disabled.
function secretKey(): string {
  const own = Deno.env.get("TAPSTAY_SECRET_KEY");
  if (own) return own;
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS") ?? "";
  try { const v = Object.values(JSON.parse(raw)).find((x) => typeof x === "string"); if (v) return v as string; } catch { /* not JSON */ }
  return raw;
}
const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false } });

async function ask(system: string, content: Anthropic.Beta.BetaContentBlockParam[], schema: unknown) {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new Error("refused");
  if (res.stop_reason === "max_tokens") throw new Error("too_long");
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return JSON.parse(text);
}

// Shapes the model's output into what the guest page reads (see guest.js), trimmed and length-capped.
const t = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const list = <T>(v: unknown, n: number, f: (x: any) => T | null): T[] =>
  Array.isArray(v) ? v.slice(0, n).map(f).filter((x): x is T => x !== null) : [];
function cleanContent(c: any) {
  return {
    name: t(c?.name, 80), place: t(c?.place, 120), greet: t(c?.greet, 500).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"), parkV: t(c?.parkV, 160),
    steps: list(c?.steps, 12, (s) => (t(s?.text, 300) ? { text: t(s.text, 300), ...(s.door ? { door: true } : {}) } : null)),
    appl: list(c?.appl, 12, (a) => (t(a?.name, 60) ? [t(a.name, 60), list(a.steps, 10, (x) => t(x, 200) || null)] : null)),
    where: list(c?.where, 20, (w) => (t(w?.item, 60) ? [t(w.item, 60), t(w.place, 160)] : null)),
    rules: list(c?.rules, 20, (r) => t(r, 200) || null),
    sos: list(c?.sos, 10, (s) => (t(s?.name, 60) ? [t(s.name, 60), t(s.number, 40)] : null)),
    tips: list(c?.tips, 12, (x) => (t(x?.name, 80) ? [t(x.kind, 20), t(x.name, 80), t(x.desc, 240)] : null)),
  };
}
const time = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim()) ? v.trim() : "");

// The dashboard edits content in this shape; translation sends it back the same way.
const toModel = (c: any) => ({
  name: c.name ?? "", place: c.place ?? "", greet: c.greet ?? "", parkV: c.parkV ?? "",
  steps: (c.steps ?? []).map((s: any) => ({ text: s.text ?? "", door: !!s.door })),
  appl: (c.appl ?? []).map((a: any) => ({ name: a[0] ?? "", steps: a[1] ?? [] })),
  where: (c.where ?? []).map((w: any) => ({ item: w[0] ?? "", place: w[1] ?? "" })),
  rules: c.rules ?? [],
  sos: (c.sos ?? []).map((s: any) => ({ name: s[0] ?? "", number: s[1] ?? "" })),
  tips: (c.tips ?? []).map((x: any) => ({ kind: x[0] ?? "", name: x[1] ?? "", desc: x[2] ?? "" })),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  // Only signed-in hosts (non-anonymous users with a profile row) may use this.
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user || user.is_anonymous) return json({ error: "unauthorized" }, 401);
  const { data: profile } = await admin.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (!profile) return json({ error: "unauthorized" }, 401);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "not_configured" }, 503);

  const body = await req.json().catch(() => ({}));
  try {
    if (body.mode === "extract") {
      const lang = LANGS[body.lang] ? body.lang : "en";
      const parts: Anthropic.Beta.BetaContentBlockParam[] = [];
      if (body.file) {
        const { type, data } = body.file;
        if (!FILE_TYPES.includes(type) || typeof data !== "string" || data.length > MAX_FILE_B64) return json({ error: "bad_file" }, 400);
        parts.push(type === "application/pdf"
          ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
          : { type: "image", source: { type: "base64", media_type: type, data } });
      }
      const text = typeof body.text === "string" ? body.text.slice(0, MAX_TEXT) : "";
      if (!text.trim() && !parts.length) return json({ error: "empty" }, 400);
      parts.push({ type: "text", text: `Host's notes:\n\n${text || "(see the attached file)"}` });
      const out = await ask(EXTRACT_PROMPT.replace("{LANG}", LANGS[lang]), parts, EXTRACT);
      const i = out.info ?? {};
      return json({
        info: { hostName: t(i.hostName, 40), phone: t(i.phone, 30), ssid: t(i.ssid, 40), pass: t(i.pass, 63), checkIn: time(i.checkIn), checkOut: time(i.checkOut) },
        content: cleanContent(out.content),
      });
    }

    if (body.mode === "translate") {
      const to = (Array.isArray(body.to) ? body.to : []).filter((l: string) => LANGS[l] && l !== body.from).slice(0, 11);
      if (!to.length || typeof body.content !== "object") return json({ error: "empty" }, 400);
      const src = JSON.stringify(toModel(cleanContent(body.content)));
      const results = await Promise.allSettled(to.map((l: string) =>
        ask(TRANSLATE_PROMPT.replace("{LANG}", LANGS[l]), [{ type: "text", text: src }], CONTENT)));
      const content: Record<string, unknown> = {};
      results.forEach((r, k) => { if (r.status === "fulfilled") content[to[k]] = cleanContent(r.value); });
      return json({ content, failed: to.filter((_: string, k: number) => results[k].status !== "fulfilled") });
    }

    if (body.mode === "reply") {
      if (typeof body.bookingId !== "string") return json({ error: "empty" }, 400);
      const { data: b } = await admin.from("bookings")
        .select("check_in,check_out,label,guest,properties(owner_id,name,default_lang,timezone,info,content,notes,sections)")
        .eq("id", body.bookingId).maybeSingle();
      const p: any = b?.properties;
      if (!b || !p || p.owner_id !== user.id) return json({ error: "unauthorized" }, 401);
      const { data: msgs } = await admin.from("messages").select("sender,body,created_at")
        .eq("booking_id", body.bookingId).order("created_at", { ascending: false }).limit(30);
      const thread = (msgs ?? []).reverse();
      if (!thread.some((m) => m.sender === "guest")) return json({ error: "no_messages" }, 400);
      const { pass: _pass, ...info } = p.info ?? {};
      const facts = {
        property: p.name, today: new Date().toLocaleDateString("en-CA", { timeZone: p.timezone || "UTC" }),
        stay: { checkIn: b.check_in, checkOut: b.check_out, guestName: (b.guest as any)?.name ?? b.label ?? "" },
        info: { ...info, wifiPassword: p.info?.pass ?? "" },
        page: p.content?.[p.default_lang] ?? p.content?.en ?? {},
        notes: p.notes ?? [],
      };
      const convo = thread.map((m) => `${m.sender === "guest" ? "Guest" : "Host"} (${m.created_at.slice(0, 16).replace("T", " ")}): ${m.body}`).join("\n");
      const out = await ask(REPLY_PROMPT, [{ type: "text", text: `Property information:
${JSON.stringify(facts)}

Conversation:
${convo}` }], REPLY);
      return json({ reply: t(out.reply, 2000) });
    }

    return json({ error: "bad_mode" }, 400);
  } catch (err) {
    const code = err instanceof Error && ["refused", "too_long"].includes(err.message) ? err.message : "ai_failed";
    console.error(err);
    return json({ error: code }, 502);
  }
});
