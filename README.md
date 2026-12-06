# Domche

**Live demo:** https://tap-stay.rough-lab-a334.workers.dev/

A guest page for short-term rentals plus a dashboard for hosts, backed by Supabase.

**Tech stack:** JavaScript (vanilla), HTML/CSS, GSAP + ScrollTrigger and Lenis for animation and smooth scrolling, Supabase (PostgreSQL, Auth, Row Level Security, Realtime, Storage, Edge Functions in TypeScript), Resend for email, hosted on Cloudflare Workers.

**Guests** pick a language (12 languages), enter their booking code or open the host's link, fill in their details, and get the property page: Wi‑Fi with a QR join code, arrival steps, a door code that the server only releases during the stay, appliances, host notes, house rules, local tips, and a live chat with the host.

**Hosts** sign in with an email link and see all their properties. For each one they can:
- check ownership: address + legal name are compared with public land records where available; otherwise they upload a redacted ownership document for remote review
- add their Airbnb listing link (kept separate from ownership; Airbnb has no public account API)
- create bookings, which gives each guest a code and a link
- chat with guests and get notifications (in-app, browser, and email once configured)
- write notes (e.g. how to use an appliance labelled in another language)
- turn page sections on or off, edit the basic info, and change the theme

## Setup

1. Create a free project at supabase.com.
2. In **SQL Editor**, run the files in `supabase/migrations/` in order (`0001` … `0006`). First replace `YOUR-PROJECT-REF` and `YOUR_SUPABASE_PUBLISHABLE_KEY` in `0004`, and `YOUR-PROJECT-REF` in `0006` and `_headers`.
3. In **Authentication → Sign In / Providers**, turn on **Allow anonymous sign-ins** (guests use an anonymous session tied to their booking code). Email sign-in is on by default.
4. In **Authentication → URL Configuration**, set the Site URL to where you host the app and add `http://localhost:8765` to the redirect URLs for local testing.
5. Copy the project URL and the **publishable** key from **Project Settings → API Keys** into `js/config.js`.
6. Serve the folder, e.g. `python -m http.server 8765`, and open `http://localhost:8765`.

Supabase's built-in email sender is rate-limited (a few emails per hour), so use your own SMTP for login emails:

1. Create a [Resend](https://resend.com) account and an API key.
2. In **Authentication → Emails → SMTP Settings**, enable custom SMTP: host `smtp.resend.com`, port `465`, username `resend`, password = the API key, plus a sender name and sender email.

Resend's test sender `onboarding@resend.dev` only delivers to the address you signed up to Resend with. For real hosts, verify your own domain in Resend and use an address on it.

### Email notifications

New notifications (guest message, guest filled in details) are emailed to the host in their language.

1. Migration `0004_email_notifications.sql` adds a trigger that calls the edge function with just the notification id.
2. Deploy `supabase/functions/notify-email`.
3. In **Edge Functions → Secrets** set `RESEND_API_KEY`, `MAIL_FROM` (for example `Domche <onboarding@resend.dev>`). The function reads the project's secret key from `SUPABASE_SECRET_KEYS`, which Supabase provides automatically.

The function loads the notification itself, sends it once (it marks `emailed_at`), and respects the host's email opt-out.

### Fill a page with AI

In **Customize**, a host can paste their usual check-in message or house manual (or upload a PDF or photo of it). Claude sorts it into the page sections as a draft that the host checks and saves. The same function translates a saved page into all 12 languages. It never fills in the door code.

1. Deploy `supabase/functions/ai-fill`.
2. In **Edge Functions → Secrets** set `ANTHROPIC_API_KEY` (from the [Claude Console](https://console.anthropic.com)).

Only signed-in hosts can call it. Until the key is set, the dashboard says AI isn't switched on.

### Guest reminders

A host can switch on automatic reminders for a property (**Property info**). Registered guests then get a message the evening before check-in (from 17:00, with the check-in time and a link to their page) and the morning of check-out (08:00–13:00, with the check-out time), in their own language and the property's time zone. Each reminder is posted in the chat and emailed to the guest, once.

1. Run `supabase/migrations/0007_reminders.sql` with your project ref and publishable key in the cron job. It runs every hour at :05.
2. Deploy `supabase/functions/send-reminders`. It uses the same `RESEND_API_KEY` and `MAIL_FROM` as notify-email. Optional: `SITE_URL` for the link.

Emails to guests need a sending domain verified in Resend; the `onboarding@resend.dev` test sender only delivers to your own address. The chat reminders work either way.

### Reviewing ownership documents

Uploaded documents are in the private `ownership-docs` storage bucket. After checking one, set `ownership` to `approved` or `rejected` (and `reviewed_at` to now) in the `property_verifications` table. Hosts cannot change this table themselves.

## How access is protected

All rules live in the database (row level security and security-definer functions in the migration):
- hosts only see their own properties, bookings, messages and notifications
- a guest's session is linked to a booking by its code; it can read that booking's page and chat, nothing else
- the door code is only returned by `door_code()` between check-in and check-out in the property's time zone
- address, legal name, verification status and the plan can't be edited by the host
- wrong booking-code guesses are rate limited per guest session (8 per 15 minutes)

## Still sample data

`public_records` contains three demo addresses. Real lookups need a source per country; many land registries (e.g. the German Grundbuch) need authorised or paid access. Host-written text is shown in the host's language; automatic translation would need a translation API.
