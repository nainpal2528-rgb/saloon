# CUTSYNC — Separate Portal Frontend Demo

## Pages
- `index.html` — customer booking and tracking only
- `barber.html` — separate barber workspace (demo PIN: `2468`)
- `admin.html` — separate admin dashboard (demo PIN: `2468`)

## Run locally
Use VS Code Live Server or any local HTTP server. Do not open the files with `file://`; the PWA service worker requires HTTP/HTTPS.

## Mobile notifications
1. Open the customer or barber page over HTTPS (or localhost for development).
2. Tap **Enable notifications** and allow browser permission.
3. Booking confirmation and barber actions can show browser notifications. Turn reminders are scheduled while the page is running.
4. Install the site from the browser menu to use the PWA shell.

**Important limitations:** This is still a frontend-only demo. Data is stored in browser localStorage and does not sync between different phones. The demo PIN is visible in JavaScript and is NOT secure authentication. Notifications while the browser/page is fully closed require a real backend, Web Push subscription storage, VAPID keys and server-side push jobs. Production must use server-side role authentication, PHP/MySQL APIs, and real-time updates (e.g. polling/WebSocket).

## Queue logic fixes in this update
- **First available** now compares the projected start time of a new booking after each barber's entire existing queue. An idle barber is selected ahead of a barber who already has customers waiting.
- **One active token per mobile number:** a phone number cannot create a second active booking while its current booking is waiting or in service. Completed/cancelled bookings do not block future visits.
- **Running late:** the same booking record gets a `lateNotice` and updated timestamp. The barber queue displays the late label and the latest update time.
- **Rejoin with a new token:** the existing booking record is moved to the end and its token is replaced in-place. The old token is not left as a second queue row.
- **Same-browser tabs:** localStorage updates are broadcast to other tabs on the same origin so the customer and barber pages refresh together.

This is still a browser-only demo. Different phones/devices need a PHP/MySQL API and server-side real-time events; localStorage cannot synchronize phones.


## Booking options added
- **Book now:** joins the current live queue.
- **Later today:** choose a preferred time today.
- **Advance booking:** choose a date/time from tomorrow through the next 7 days.
- Booking times are accepted in 15-minute increments during the configured salon opening hours (default: 9:00 AM–9:00 PM).
- The booking scheduler checks both barbers' projected queue finish times and assigns the barber with the earliest feasible start.
- Barber portal lists future appointments with the scheduled date/time. The Start Service action stays disabled until the next booking is due.
- Customer tracking and the admin list show the calculated ETA.

**Scheduling note:** this frontend demo treats the selected date/time as the earliest preferred start. If the barber's existing services run beyond that time, the system moves the estimated start later and displays that updated ETA. A true guaranteed slot calendar needs backend capacity locking and server-side transaction checks.

Opening hours can be changed in `js/data.js` under `settings.openingHour` and `settings.closingHour` (24-hour format).
