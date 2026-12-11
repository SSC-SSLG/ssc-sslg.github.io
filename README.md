# QR Attendance

Students register once on their phone, then scan a rotating QR code shown at the event to **time in** when they arrive and **time out** when they leave. Every scan is saved to a Google Sheet.

- **Students:** open the app link on a phone → register once → tap **Time In** or **Time Out** → scan the QR on the screen.
- **Organizers:** open `…/#/admin` → create an event → show the **Time In QR** or **Time Out QR** on one or more screens.
- **Backup lane:** a student whose camera doesn't work shows their own QR, and staff scan it with **Scan students**.

Everything runs on free services: **GitHub Pages** (the website), **Google Apps Script** (the server) and **Google Sheets** (the database).

---

## What you need

- A Google account
- A GitHub account
- [Node.js](https://nodejs.org) 20 or newer (only for running the app on your computer)

---

## 1. Create the Google Sheet and paste the backend

1. Go to [sheets.google.com](https://sheets.google.com) and create a **blank spreadsheet**. Name it something like *Attendance 2026*.
2. In the menu, click **Extensions → Apps Script**. A code editor opens in a new tab.
3. Delete everything in `Code.gs`, then copy the **whole** contents of [`apps-script/Code.gs`](apps-script/Code.gs) from this project and paste it in.
4. Click the **Save** icon (💾).

## 2. Set the admin password

1. In the Apps Script editor, click the **gear icon (Project Settings)** on the left.
2. Scroll down to **Script Properties** → **Add script property**.
3. Property: `ADMIN_PASSWORD`. Value: a strong password (12+ characters). This is the **staff** password.
4. Add a second property: `SUPER_ADMIN_PASSWORD`, with a different strong password. Keep this one to yourself.
5. Click **Save script properties**.

| Login | Can do |
|---|---|
| `SUPER_ADMIN_PASSWORD` (super admin) | Everything: create, edit, delete and activate events, **open/close Time Out**, Students page, Google Sheet link, plus everything staff can do. |
| `ADMIN_PASSWORD` (staff) | Run the event only: show the **Time In QR** / **Time Out QR** and **Scan students**. |

Until `SUPER_ADMIN_PASSWORD` is set, `ADMIN_PASSWORD` has full (super admin) access.

> The password lives only here, never in the website code. Don't add `QR_SECRET` yourself; the next step creates it.

## 3. Run `setup()` once

1. Go back to the **Editor** (the `< >` icon).
2. In the toolbar dropdown next to **Debug**, choose **`setup`**, then click **Run**.
3. Google asks for permission: **Review permissions** → pick your account → **Advanced** → **Go to (project name) (unsafe)** → **Allow**.
   (It says "unsafe" only because you wrote the script yourself and Google hasn't reviewed it.)
4. Go back to your Sheet. You should now see 3 tabs: **Attendance, Students, Events**.

`setup()` also sets the spreadsheet's timezone to Asia/Manila and creates a random `QR_SECRET` in Script Properties. It is safe to run again later.

## 4. Deploy the Apps Script as a Web app

1. In the Apps Script editor, click **Deploy → New deployment**.
2. Click the gear next to **Select type** → **Web app**.
3. Set:
   - **Execute as:** *Me*
   - **Who has access:** *Anyone*
4. Click **Deploy**, then copy the **Web app URL** (it ends with `/exec`).

Test it: open the URL in your browser. You should see `{"ok":true,"data":{"status":"ok",…}}`.

## 5. Put the URL in the app

**On your computer** (for testing locally):

```bash
cp .env.example .env
```

Open `.env` and replace the example with your URL:

```
VITE_API_URL=https://script.google.com/macros/s/XXXXXXXX/exec
```

**On GitHub** (for the live site): in your repository go to **Settings → Secrets and variables → Actions → Variables tab → New repository variable**.
- Name: `VITE_API_URL`
- Value: the same `/exec` URL

> This URL is not a secret (anyone can see it in the website's code), which is why it's a *variable*. All the real protection (the password, QR signing and duplicate checks) happens inside Apps Script.

## 6. Set the repository name in `vite.config.ts`

Open `vite.config.ts` and set `base`:

- Repository named **`YOUR-USERNAME.github.io`** (served at the root of the domain): `base: '/'`. This project uses this.
- Any other repository name: the name with a slash on both sides. Example: for `github.com/juan/school-attendance` use `base: '/school-attendance/'`.

## 7. Push to GitHub and turn on Pages

1. Create a **new public repository** on GitHub (no README, so it's empty).
2. In this project folder:
   ```bash
   git init
   git add .
   git commit -m "QR attendance app"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   git push -u origin main
   ```
3. In the repository, go to **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Open the **Actions** tab. When the "Deploy to GitHub Pages" run turns green, your app is live at:
   `https://YOUR-USERNAME.github.io/YOUR-REPO/`

If the first run failed because Pages wasn't turned on yet, open the failed run and click **Re-run all jobs**.

## 8. After you change `Code.gs`: redeploy without changing the URL

Saving the code is **not** enough. The web app keeps running the old version until you deploy again:

1. **Deploy → Manage deployments**.
2. Click the **pencil (Edit)** icon on your existing deployment.
3. **Version → New version** → **Deploy**.

The URL stays the same, so you don't need to change `VITE_API_URL`.
(Don't use *New deployment* for updates: that creates a **new** URL.)

## 9. Test it end to end

1. **Admin:** open `https://YOUR-USERNAME.github.io/YOUR-REPO/#/admin` and log in with your `ADMIN_PASSWORD`.
2. **Events** tab → create an event for **today**, with a time window that includes **now** (Philippine time), then tap **Open Time In** on it (new events start with Time In closed).
3. Click **Time In QR** on the event, then **Full screen**. This is what you project at the venue.
4. **Phone:** open `https://YOUR-USERNAME.github.io/YOUR-REPO/` in **Chrome (Android) or Safari (iPhone)**, register (name, year level, department - section, adviser), tap **Time In**, allow the camera, and point it at the QR.
5. You should see a green **Timed in** screen. The count on the QR display goes up, and a new row appears in the **Attendance** tab of the Google Sheet.
6. Back on the phone's home screen, **Time In** is gone. As super admin, tap **Open Time Out** on the event: **Time Out** appears on the phone (within 2 minutes, or right away after reopening the app). On the QR screen, switch to **Time Out QR** (button at the top), then tap **Time Out** on the phone and scan it. The two codes are different: scanning the wrong one is rejected.
7. After timing out, the phone shows no buttons ("You've timed out").
8. **Backup lane:** on a second phone logged in as admin, open **Scan students** on the event. On a registered student's phone, tap **Camera not working? Show my QR to staff** and scan that code with the staff phone.

### Running locally

```bash
npm install
npm run dev
```

Open the printed URL (e.g. `http://localhost:5173/`). To test the camera on a real phone, use the GitHub Pages link: phones only allow camera access over `https://`.

---

## Using the app

### Students

1. **Register once:** last name, first name, middle initial (optional), **Year Level** (1st–5th Year), **Department - Section** (e.g. `IT-1A`) and **Adviser (complete name)**. Everything except the middle initial is required.
2. The home screen shows their name, year level, section and adviser, plus today's attendance.
3. **Time In** shows when an event is open (active, Time In opened, and today) and they haven't timed in. After timing in, only **Time Out** shows (once the super admin has opened it). After timing out, no buttons show. Both buttons show the **event name**, so students know which event they're scanning for.
4. If the event has **requirements**, tapping **Time In** first shows a pop-up (e.g. *Please present your ticket and proof of enrollment.*); **OK, continue to scan** opens the scanner.
5. If another event opens the same day, **Time In** comes back on its own (the phone checks every 2 minutes, and right away when the app is reopened).
6. If the camera doesn't work, they tap **Camera not working? Show my QR to staff** and go to the staff line.

Warnings students may see:
- **Private / incognito tab:** the phone forgets them when the tab closes. They should use a normal tab.
- **Messenger / Facebook / Instagram:** they should tap ⋯ → *Open in Chrome* (or Safari). The app only remembers them in the browser they registered in.
- **Account not found:** their account was deleted. They must register again.

### Admins (`…/#/admin`)

The header shows whether you're logged in as **Super admin** or **Staff**. Staff only see the event list with the QR and scan buttons.

**Walk-in (students without a phone).** On each event, staff and the super admin have a **Walk-in** button. **Time In** tab: type the student's name, year level, department - section and adviser (check their school ID first) and tap **Time In**. If that student is already registered (same name, year level and section), their account is used; otherwise an account with no phone is made, and they can still register on their own phone later. **Time Out** tab: a list of walk-ins still timed in, each with a **Time Out** button. The usual rules apply: the event must be active, Time In / Time Out open, inside the time window, and not in maintenance. The Attendance sheet's new **Method** column shows how each time-in was made: `QR`, `Staff scan` or `Walk-in` (blank for rows from before this column existed).

**Maintenance mode.** At the top of **Events**, the super admin can **Turn on maintenance** before updating the app. While it's on, students see a "We're updating the app" page (it checks every minute and reopens the app by itself when maintenance is turned off), the QR screens show "Under maintenance" with no code, and all scans, including staff scans, are refused. Admins can still log in and work, and an amber banner reminds everyone it's on. The setting is the `MAINTENANCE` Script Property (`1` = on). It can take up to 5 minutes to apply if you change that property by hand, but the button applies it right away.

**Time In is closed until the super admin opens it.** Each event shows *Time In closed* / *Time In open*. While it's closed, the Time In QR screen shows **"Time In isn't open yet. Time In hasn't been opened for this event. Please contact your administrator."** with no QR and no countdown, time-in scans (including staff scans) are rejected, and students don't see the Time In button. The super admin taps **Open Time In** when it's time, and can **Close Time In** again. Once open, the event's time window still applies. Events created before this switch existed count as open.

**Time Out is closed until the super admin opens it.** Each event shows *Time Out closed* / *Time Out open*. While it's closed, the Time Out QR screen shows **"It's not yet time to time out. Time Out hasn't been opened for this event. Please contact your administrator."** with no QR and no countdown (it switches to the QR by itself once it's opened), time-out scans are rejected, and students who timed in see "Time Out isn't open yet. Please wait until it's time to time out.". The super admin taps **Open Time Out** on the event when it's time, and can **Close Time Out** again.

| Page | What it does |
|---|---|
| **Events** (super admin) | Create events, optionally with **Requirements** (e.g. *Please present your ticket and proof of enrollment.*), which students see in a pop-up when they tap **Time In**. Each event has **Activate/Deactivate**, **Open/Close Time Out**, **Time In QR**, **Time Out QR**, **Scan students**, **Edit** (name, date, time window, requirements; past attendance rows keep the old name) and **Delete** (🗑). Deleting an event stops its QR codes; attendance already recorded stays in the sheet. |
| **Students** (super admin) | Everyone who registered, with search (name, year, section or adviser). **Delete** (🗑) removes the account so the student can register again, e.g. after changing phones. Their past attendance stays. |
| **Google Sheet ↗** | Opens the spreadsheet. Attendance is read there (Attendance tab). |

**Deactivated events:** while an event is deactivated, its QR screens show **"This event is deactivated. Scans are paused. Please contact your administrator."** instead of the QR, with no countdown. They come back by themselves when the event is activated again. Likewise, outside the event's time-in window the **Time In QR** screen shows **"Time In hasn't started yet. It opens at 7:00 AM."** or **"Time In has ended."** instead of the QR, and the QR appears by itself when the window opens.

**Several screens at once:** you can open the same event's QR on 4 or more devices (log in on each). Every screen shows the same code and the same countdown, so students can scan whichever line is shortest. The live count on each screen includes scans from all screens.

**Scan students (backup lane):** on a phone, open **Scan students** on the event, pick **Time In** or **Time Out**, and point the back camera at the student's QR. A green card shows the student's name, year level and section; a red card shows the problem. The same rules apply as when students scan themselves. Students still scan the projected QR by default; this lane is for camera problems.

### The Google Sheet

| Tab | Columns |
|---|---|
| **Attendance** | Full Name, Adviser, Time In, Event Name, Event ID, Student ID, Device ID, Time Out, Year Level (e.g. *1st Year*), Department - Section, Method (QR, Staff scan or Walk-in) |
| **Students** | Student ID, Last Name, First Name, MI, Full Name, Adviser, Device ID, Registered At, Year Level (1–5), Department - Section |
| **Events** | Event ID, Name, Date, Start Time, End Time, Active, Created At, Requirements, Time Out Open, Time In Open |

New columns were added at the end, so older rows keep their positions (their new columns are blank). Headers are added automatically.

---

## How it works

| Piece | Where |
|---|---|
| Website (React + Vite + Tailwind + shadcn/ui) | `src/` → GitHub Pages |
| Server API | `apps-script/Code.gs` → Apps Script Web app |
| Database | The Google Sheet's 3 tabs |
| Deploy | `.github/workflows/deploy.yml` |

**QR security:** event codes are `ATT|<eventId>|<period>|<signature>` (Time In) and `OUT|…` (Time Out). Student codes for the backup lane are `STU|<studentId>|<period>|<signature>`. `period` changes every 30 seconds, and `signature` is an HMAC made with `QR_SECRET`, which only Apps Script knows. A screenshot therefore stops working after 30–60 seconds, and nobody can make their own valid code. Every QR screen counts down against the server's clock and gets the next code in advance, so all screens change at the same moment.

**Time-in rules (checked by the server):** valid and fresh QR → event exists and is active → now is inside the event's time window (Manila time) → student exists and this is their phone → student hasn't timed in yet → this phone hasn't timed in a *different* student for this event → row added.

**Time-out rules:** valid and fresh Time Out QR → event is active and it's the event's date → the student timed in and hasn't timed out → Time Out is written to their row. Time-out is allowed any time after time-in that day, while the event is active.

**Staff scans** check the student's QR, then apply the same time-in or time-out rules.

**Speed:** each scan reads only the current event's rows (found with a sheet search), so scans don't slow down as past events pile up.

**Admin sessions** last 8 hours and end when the browser tab is closed. Each device logs in on its own; logging in on one doesn't log out another.

## Notes and limits

- **Device IDs are a deterrent, not proof of identity.** Clearing the browser's site data or using another browser creates a new device ID; that student then needs the organizer to delete their account before registering again.
- **Who is who:** a student is identified by **name + year level + department - section** (case doesn't matter). Typos in the section or adviser show up as different values in the sheet.
- **Big crowds:** scans are written one at a time (so there are never duplicates), roughly 60–100 per minute in total no matter how many screens you use. About 1,000 students need at least 10–17 minutes to check in. More screens shorten the lines, but staggering arrivals (e.g. by year level) helps most. In a big rush some phones may see "server is busy, try again".
- **Editing the sheet by hand:** you can, but don't rename the tabs or reorder the columns. Changes to Events made directly in the sheet can take up to 60 seconds to show up (they are cached).
- **Messenger / Facebook / Instagram** in-app browsers often block the camera. The app tells students to open the link in Chrome or Safari. Fallbacks: **"Take a photo of the QR"** in the scanner, or the staff backup lane.
- **One phone per student:** a phone that registered a student can't register anyone else, a student can't register on a second phone, and time-ins only count from the student's own phone. If a student **changes or loses their phone**, either:
  - **Admin → Students → Delete** their account; they register again (past attendance stays in the sheet under their old record), or
  - in the **Students** sheet, **clear their Device ID cell**; their next registration on the new phone (same name, year level and section) binds to the same record.
- **Deleting a student during an event:** if they already timed in and re-register on the same phone, their earlier time-in moves to the new account: Time In says "Already timed in" and Time Out works as usual. (On a different phone, the old time-in stays under the deleted account.)
- **Deleting an event:** students scanning its QR get "Invalid QR code". Deactivate it instead if you only want to pause scanning.
- **Changing passwords:** edit `ADMIN_PASSWORD` (staff) or `SUPER_ADMIN_PASSWORD` in Script Properties. No redeploy is needed. People already logged in stay logged in until their 8-hour session ends.
- **Forcing all QR codes to change** (e.g. if you think the secret leaked): delete `QR_SECRET` in Script Properties and run `setup()` again.
