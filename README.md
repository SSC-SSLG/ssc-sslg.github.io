# QR Attendance

Students register once on their phone, then scan a rotating QR code shown at the event. Each time-in is saved to a Google Sheet.

- **Students:** open the app link on a phone → register once → scan the QR on the screen.
- **Organizers:** open `…/#/admin` on a laptop → create an event → show the QR on a projector or TV.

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
3. Property: `ADMIN_PASSWORD`. Value: a strong password (12+ characters). This is the password for the admin pages.
4. Click **Save script properties**.

> The password lives only here, never in the website code. Don't add `QR_SECRET` yourself; the next step creates it.

## 3. Run `setup()` once

1. Go back to the **Editor** (the `< >` icon).
2. In the toolbar dropdown next to **Debug**, choose **`setup`**, then click **Run**.
3. Google asks for permission: **Review permissions** → pick your account → **Advanced** → **Go to (project name) (unsafe)** → **Allow**.
   (It says "unsafe" only because you wrote the script yourself and Google hasn't reviewed it.)
4. Go back to your Sheet. You should now see 4 tabs: **Attendance, Students, Advisers, Events**.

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

Open `vite.config.ts` and change `base` to **your** repository name, with a slash on both sides:

```ts
base: '/your-repo-name/',
```

Example: for `github.com/juan/school-attendance` use `'/school-attendance/'`.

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
2. **Advisers** tab → optionally add advisers. Students type their adviser's name; listed advisers appear as suggestions and keep spelling consistent.
3. **Events** tab → create an event for **today**, with a time window that includes **now** (Philippine time).
4. Click **Time In QR** on the event, then **Full screen**. This is what you project at the venue. When it's time to leave, switch to **Time Out QR** (button at the top of the QR screen). The two codes are different: a Time In scan of the Time Out code is rejected, and vice versa.
5. **Phone:** open `https://YOUR-USERNAME.github.io/YOUR-REPO/` in **Chrome (Android) or Safari (iPhone)**, register, allow the camera, and point it at the QR.
6. You should see a green **Timed in** screen. The count on the QR display goes up, and a new row appears in the **Attendance** sheet and the **Attendance** admin tab.
7. Scan again: you should see **"Already timed in at …"**.

### Running locally

```bash
npm install
npm run dev
```

Open the printed URL (e.g. `http://localhost:5173/your-repo-name/`). To test the camera on a real phone, use the GitHub Pages link: phones only allow camera access over `https://`.

---

## How it works

| Piece | Where |
|---|---|
| Website (React + Vite + Tailwind + shadcn/ui) | `src/` → GitHub Pages |
| Server API | `apps-script/Code.gs` → Apps Script Web app |
| Database | The Google Sheet's 4 tabs |
| Deploy | `.github/workflows/deploy.yml` |

**QR security:** the QR contains `ATT|<eventId>|<period>|<signature>`. `period` changes every 30 seconds, and `signature` is an HMAC made with `QR_SECRET`, which only Apps Script knows. A screenshot of the QR therefore stops working after 30–60 seconds, and nobody can make their own valid QR.

**Time-in rules (checked by the server):** valid and fresh QR → event exists and is active → now is inside the event's time window (Manila time) → student exists → student hasn't timed in yet → this phone hasn't timed in a *different* student for this event → row added.

**Admin sessions** last 8 hours and end when the browser tab is closed.

## Notes and limits

- **Re-register keeps the phone's device ID**, so "Not you? Re-register" can't be used to time in a second student from the same phone. Clearing the browser's site data or using another browser does create a new device ID; this is a deterrent, not proof of identity.
- **Big crowds:** Apps Script handles about 30 requests at the same time, and time-ins are written one at a time (so there are never duplicates). With hundreds of students scanning in the same minute, some phones may wait a few seconds, or see "server is busy, try again". Asking sections to scan in batches helps.
- **Editing the sheet by hand:** you can, but don't rename the tabs or reorder the columns. Changes to Advisers and Events made directly in the sheet can take up to 60 seconds to show up (they are cached).
- **Messenger / Facebook / Instagram** in-app browsers often block the camera. The app detects this and tells students to open the link in Chrome or Safari. There is also a **"Take a photo of the QR"** fallback.
- **One phone per student:** a phone that registered a student can't register anyone else, a student can't register on a second phone, and time-ins only count from the student's own phone. If a student **changes or loses their phone** (or clears their browser data), open the **Students** sheet and **clear their Device ID cell**. Their next registration on the new phone binds to the same record, so their past attendance stays with them. To remove a student completely (e.g. a misspelled name), delete their row instead.
- **Changing the admin password:** edit `ADMIN_PASSWORD` in Script Properties. No redeploy is needed.
- **Forcing all QR codes to change** (e.g. if you think the secret leaked): delete `QR_SECRET` in Script Properties and run `setup()` again.
