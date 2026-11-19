# lepni.me — prototype

A guest page for short-term rentals plus a dashboard for hosts.

**Guests** pick a language (12 languages), enter their booking code or open the host's link, fill in their details, and get the property page: Wi‑Fi with a QR join code, arrival steps, a door code that only appears during the stay, appliances, host notes, house rules, local tips, and a live chat with the host.

**Hosts** sign in and see all their properties. For each one they can:
- check ownership: address + legal name are compared with public land records where available; otherwise they upload a redacted ownership document for remote review
- add their Airbnb listing link (kept separate from ownership; Airbnb has no public account API)
- create bookings, which gives each guest a code and a link
- chat with guests and get notifications (in-app, browser; email needs a server)
- write notes (e.g. how to use an appliance labelled in another language)
- turn page sections on or off, edit the basic info, and change the theme

## Run it

Open `index.html` in a browser, or serve the folder (`python -m http.server`) for the full experience. To see the live chat, open the page in two tabs: one as a guest (demo code `K7Q2AB`), one as a host (`anna@example.com`).

## What is mocked

Everything is stored in the browser's `localStorage` (`js/store.js`), so it only syncs between tabs of the same browser. Each `store` function stands in for a future server endpoint. Before real use these need a backend:
- logins (hosts currently sign in with just an email)
- door codes and guest data, which must never ship to the browser before the stay
- public-records lookups (`PUBLIC_RECORDS` in `js/seed.js` is sample data; each country needs its own, often paid or restricted, source)
- document review and storage
- email notifications
- machine translation of host-written text (it is currently shown in the host's language, with a note)
