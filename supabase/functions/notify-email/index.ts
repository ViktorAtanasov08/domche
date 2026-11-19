// Called by a Supabase Database Webhook on INSERT into public.notifications.
// Secrets: RESEND_API_KEY, WEBHOOK_SECRET, MAIL_FROM (e.g. "lepni.me <notify@yourdomain.com>").
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

Deno.serve(async (req) => {
  if (req.headers.get("x-webhook-secret") !== Deno.env.get("WEBHOOK_SECRET")) {
    return new Response("forbidden", { status: 403 });
  }
  const { type, record } = await req.json();
  if (type !== "INSERT" || !record?.email) return new Response("skipped");

  const { data: owner } = await admin.from("profiles").select("email,email_notifications").eq("id", record.owner_id).single();
  if (!owner?.email_notifications) return new Response("opted out");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("MAIL_FROM"),
      to: owner.email,
      subject: "lepni.me: ново известие",
      text: `${record.text}\n\nОтворете таблото си в lepni.me, за да отговорите.`,
    }),
  });
  return new Response(res.ok ? "sent" : await res.text(), { status: res.ok ? 200 : 502 });
});
