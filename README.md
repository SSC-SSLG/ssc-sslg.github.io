# QR Attendance

Students register once on their phone. At the event, staff at the **attendance desk** search the student's name and tap **Time In** when they arrive and **Time Out** when they leave. Every time-in and time-out is saved to a Google Sheet. No QR codes or cameras are needed.

- **Students:** open the app link on a phone → register once → see whether Time In or Time Out is open, what to bring, and their own times.
- **Staff:** open `…/#/admin` → **Attendance desk** on the event → type part of a name → **Time In** or **Time Out**.
- **Not registered (no phone):** staff tap **Add student** on the desk and type the student's details; they are added and timed in at once.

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
| `ADMIN_PASSWORD` (staff) | Run the event only: the **Attendance desk**. |

Until `SUPER_ADMIN_PASSWORD` is set, `ADMIN_PASSWORD` has full (super admin) access.

> The password lives only here, never in the website code. Don't add `QR_SECRET` yourself; the next step creates it.

## 3. Run `setup()` once

1. Go back to the **Editor** (the `< >` icon).
2. In the toolbar dropdown next to **Debug**, choose **`setup`**, then click **Run**.
3. Google asks for permission: **Review permissions** → pick your account → **Advanced** → **Go to (project name) (unsafe)** → **Allow**.
   (It says "unsafe" only because you wrote the script yourself and Google hasn't reviewed it.)
4. Go back to your Sheet. You should now see 3 tabs: **Attendance, Students, Events**.

`setup()` also sets the spreadsheet's timezone to Asia/Manila and creates a random `QR_SECRET` in Script Properties (used only by v1's QR codes). It is safe to run again later.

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

> This URL is not a secret (anyone can see it in the website's code), which is why it's a *variable*. All the real protection (the passwords and duplicate checks) happens inside Apps Script.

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
3. Click **Attendance desk** on the event.
4. **Phone:** open `https://YOUR-USERNAME.github.io/YOUR-REPO/` in **Chrome (Android) or Safari (iPhone)** and register (name, year level, department - section, adviser). The home screen says **Time In is open** and tells the student to go to the attendance desk.
5. **Desk:** type part of the student's name, then tap **Time In**. A green card confirms it, and a new row appears in the **Attendance** tab of the Google Sheet (Method `Desk`). The phone shows the time-in within 2 minutes, or right away after reopening the app or tapping **Refresh**.
6. As super admin, tap **Open Time Out** on the event. On the desk, the student's button is now **Time Out**; tap it. The row shows **Done** with both times.
7. **Add student:** search a name that isn't registered, tap **Not registered? Add student**, fill in the form and tap **Add and Time In**.

### Running locally

```bash
npm install
npm run dev
```

Open the printed URL (e.g. `http://localhost:5173/`).

---

## Using the app

### Students

1. **Register once:** last name, first name, middle initial (optional), **Year Level** (1st–5th Year), **Department - Section** (e.g. `IT-1A`) and **Adviser (complete name)**. Everything except the middle initial is required.
2. The home screen shows their name, year level, section and adviser, plus today's attendance.
3. When an event is open (active, Time In opened, and today) and they haven't timed in, a green **Time In is open** card names the event and tells them to go to the attendance desk. Requirements (e.g. *Please present your ticket and proof of enrollment.*) show below it under **Bring these**.
4. After staff time them in, the card changes to **Time Out is open** (once the super admin has opened it), or "You're timed in. Time Out isn't open yet." After timing out, it shows "You've timed out."
5. The phone checks every 2 minutes, right away when the app is reopened, and when they tap **Refresh**.

Warnings students may see:
- **Private / incognito tab:** the phone forgets them when the tab closes. They should use a normal tab.
- **Messenger / Facebook / Instagram:** they should tap ⋯ → *Open in Chrome* (or Safari). The app only remembers them in the browser they registered in.
- **Account not found:** their account was deleted. They must register again.

### Admins (`…/#/admin`)

The header shows whether you're logged in as **Super admin** or **Staff**. Staff only see the event list with the **Attendance desk** button.

**Attendance desk.** Each event has one **Attendance desk** button, for staff and the super admin. Type part of the student's name (or section); every registered student who matches appears at once, with their year level, section and times for this event. The button shows what's next: **Time In** (green), **Time Out**, or **Done** once both are recorded. After each tap a green card shows who was timed in or out (a red card shows the problem, e.g. "Time In isn't open yet"), and the search box clears for the next student. The list refreshes every 30 seconds, so several desks can run at once. Check the student's school ID before tapping.

**Add student (not registered).** If the name isn't found, tap **Not registered? Add student**, type the student's name, year level, department - section and adviser, and tap **Add and Time In**. If that student is already registered (same name, year level and section), their account is used; otherwise an account with no phone is made, and they can still register on their own phone later.

The usual rules apply to every desk action: the event must be active, Time In / Time Out open, inside the time window, and not in maintenance. The Attendance sheet's **Method** column shows how each time-in was made: `Desk`, `Walk-in` (added with **Add student**), or `QR` / `Staff scan` for rows from v1 (blank for rows from before this column existed).

**Maintenance mode.** At the top of **Events**, the super admin can **Turn on maintenance** before updating the app. While it's on, students see a "We're updating the app" page (it checks every minute and reopens the app by itself when maintenance is turned off), and the attendance desk refuses every time-in and time-out. Admins can still log in and work, and an amber banner reminds everyone it's on. The setting is the `MAINTENANCE` Script Property (`1` = on). It can take up to 5 minutes to apply if you change that property by hand, but the button applies it right away.

**Time In is closed until the super admin opens it.** Each event shows *Time In closed* / *Time In open*. While it's closed, the desk refuses time-ins ("Time In isn't open yet") and students don't see **Time In is open**. The super admin taps **Open Time In** when it's time, and can **Close Time In** again. Once open, the event's time window still applies. Events created before this switch existed count as open.

**Time Out is closed until the super admin opens it.** Each event shows *Time Out closed* / *Time Out open*. While it's closed, the desk refuses time-outs and students who timed in see "Time Out isn't open yet. Please wait until it's time to time out.". The super admin taps **Open Time Out** on the event when it's time, and can **Close Time Out** again.

| Page | What it does |
|---|---|
| **Events** (super admin) | Create events, optionally with **Requirements** (e.g. *Please present your ticket and proof of enrollment.*), which students see on their phone while Time In is open. Each event has **Attendance desk**, **Activate/Deactivate**, **Open/Close Time In**, **Open/Close Time Out**, **Edit** (name, date, time window, requirements; past attendance rows keep the old name) and **Delete** (🗑). Attendance already recorded for a deleted event stays in the sheet. |
| **Students** (super admin) | Everyone who registered, with search (name, year, section or adviser). **Delete** (🗑) removes the account so the student can register again, e.g. after changing phones. Their past attendance stays. |
| **Google Sheet ↗** | Opens the spreadsheet. Attendance is read there (Attendance tab). |

**Deactivated events:** while an event is deactivated, or outside its time-in window, the desk refuses time-ins with a message saying why.

### The Google Sheet

| Tab | Columns |
|---|---|
| **Attendance** | Full Name, Adviser, Time In, Event Name, Event ID, Student ID, Device ID, Time Out, Year Level (e.g. *1st Year*), Department - Section, Method (Desk or Walk-in; QR or Staff scan for v1 rows) |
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

**Who can time students in:** only a logged-in admin (staff or super admin). Students can no longer time themselves in; their phone only shows their status.

**Time-in rules (checked by the server):** event exists and is active → Time In is open → now is inside the event's time window (Manila time) → not in maintenance → the student hasn't timed in yet → row added.

**Time-out rules:** event is active and Time Out is open → the student timed in and hasn't timed out → Time Out is written to their row.

**Speed:** each time-in or time-out reads only the current event's rows (found with a sheet search), so it doesn't slow down as past events pile up. The desk loads the student list once, then filters it on the device as you type.

**Admin sessions** last 8 hours and end when the browser tab is closed. Each device logs in on its own; logging in on one doesn't log out another.

## Notes and limits

- **Device IDs are a deterrent, not proof of identity.** Clearing the browser's site data or using another browser creates a new device ID; that student then needs the organizer to delete their account before registering again.
- **Who is who:** a student is identified by **name + year level + department - section** (case doesn't matter). Typos in the section or adviser show up as different values in the sheet.
- **Big crowds:** time-ins are written one at a time (so there are never duplicates), roughly 60–100 per minute in total no matter how many desks you run. About 1,000 students need at least 10–17 minutes to check in. More desks shorten the lines, but staggering arrivals (e.g. by year level) helps most. In a big rush a desk may see "server is busy, try again"; tap the button again.
- **Editing the sheet by hand:** you can, but don't rename the tabs or reorder the columns. Changes to Events made directly in the sheet can take up to 60 seconds to show up (they are cached).
- **One phone per student:** a phone that registered a student can't register anyone else, and a student can't register on a second phone. If a student **changes or loses their phone**, either:
  - **Admin → Students → Delete** their account; they register again (past attendance stays in the sheet under their old record), or
  - in the **Students** sheet, **clear their Device ID cell**; their next registration on the new phone (same name, year level and section) binds to the same record.
- **Deleting an event:** it disappears from the desk. Deactivate it instead if you only want to pause time-ins.
- **Changing passwords:** edit `ADMIN_PASSWORD` (staff) or `SUPER_ADMIN_PASSWORD` in Script Properties. No redeploy is needed. People already logged in stay logged in until their 8-hour session ends.
