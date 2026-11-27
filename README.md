# FlyStock – Drosophila stock manager

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24605635.svg)](https://doi.org/10.5281/zenodo.24605635)

A free, open-source web app for managing a lab's *Drosophila melanogaster* stocks: where every stock is,
who is responsible for it, when it needs flipping, which ones are in the nursery, and which student copies
were made from which lab stock.

- **Runs everywhere:** any browser, and it installs on Android and iPhone like a normal app (it's a PWA).
- **Free for a lab:** each lab runs its own copy on its own free [Firebase](https://firebase.google.com) project.
  There is no shared server, so **your data stays in your lab's own Google account**.
- **Google sign-in:** the lab head approves members and can make others admins.
- **Bring your existing spreadsheet:** the importer adapts to any column layout.

> ### 👉 New here? Follow the **[step-by-step installation guide](docs/INSTALL-GUIDE.md)**
> 🇧🇷 **[Guia de instalação em português](docs/GUIA-INSTALACAO.md)** · 🖨️ PDF: [English](docs/FlyStock-installation-guide.pdf) · [Português](docs/FlyStock-guia-de-instalacao.pdf)
>
> It's written for people with no coding experience. The **[setup page](https://guiolive-spot.github.io/flystock-app/setup.html)**
> gives you FlyStock already configured for your lab, so no file editing is needed. About 45 minutes, once.

The [Setup](#setup-about-20-minutes-one-time) section below is the short version, for people comfortable editing files.

| Dashboard | Stock details | Phone |
|---|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Stock in the nursery](docs/screenshots/stock-nursery.png) | ![Stock list on a phone](docs/screenshots/mobile-stocks.png) |

| Importing any spreadsheet | QR labels |
|---|---|
| ![Import with column matching](docs/screenshots/import-mapping.png) | ![Printable QR labels](docs/screenshots/labels.png) |

| Viewer: catalog and copy request (phone) | Admin: copy requests inbox |
|---|---|
| ![Viewer catalog with stocks selected](docs/screenshots/viewer-catalog.png) | ![Copy requests inbox](docs/screenshots/admin-requests.png) |

## Features

| | |
|---|---|
| **Unique codes** | Every stock gets a code automatically (`DM-0001`, `DM-0002`…). Copies inherit the parent code (`DM-0001.1`, `DM-0001.2`), so the lineage shows in the code itself. You can change the prefix. |
| **Location** | Location, position (rack/box/slot), temperature and the person responsible for each stock. Moves are logged. In the stock list, type in the 📍 location filter (e.g. `box 4`) to see only the stocks in that place. It searches location and position, ignores upper/lower case, and matches whole numbers (`box 4` doesn't show box 40 or 14). |
| **Lab stock → student copy** | "Make a copy" creates a linked stock for a student. Both stocks show the link (parent ↔ copies) in their history. |
| **Flip reminders** | Flip interval defaults to the temperature (25 °C → 14 d, 18 °C → 28 d…, configurable per stock). Shows overdue / due today / due soon, with one-tap and bulk flipping (flips can be backdated). App badge and notifications. |
| **Nursery** | "Send to nursery" records the reason (weak, mites, mold…), moves the stock to the nursery, and switches it to a shorter flip schedule. "Return" puts it back where it was. |
| **History & audit** | Every action (created, flipped, moved, copied, nursery, edits, notes) is logged with who did it and when. There's a full activity log you can export to CSV. |
| **QR labels** | Print vial/box labels with a QR code. Scanning one with a phone camera opens that stock. |
| **Users & roles** | Google sign-in. New people stay *pending* until an admin approves them as **User** or **Viewer** (see [Roles](#roles)). The rules are enforced on the server (`firestore.rules`), not just in the app. |
| **Copy requests** | Viewers browse a genotype-only catalog, tick the stocks they want and click **Request stock copy**. The PI gets an e-mail with their name and address, and answers from the app's **Requests** inbox. |
| **Import / export** | Import any lab's spreadsheet (Excel/CSV/paste) with column matching, preview, template and undo. Export everything to CSV. |
| **Offline** | Works with poor Wi-Fi: changes show immediately and sync when the connection comes back. |
| **Backups** | One-click Excel backup, plus a free automatic weekly backup to a Google Sheet in your Drive. |

### Roles
| Role | What they can do |
|---|---|
| **Admin** (PI / IT / stock manager) | Everything: all stocks, users and roles, settings, import, backups, copy requests. There can be several admins. |
| **User** (lab member) | Sees all stocks and their history. On **lab stocks**: only **add notes** and **make a copy** (and print labels). Copies they make, and new stocks they create, are **their personal stocks**, which they fully manage: flip, move, edit, nursery, archive, delete. |
| **Viewer** | Sees only a **catalog** of the living lab stocks: code, name, genotype, chromosomes, balancers and markers. No locations, people, notes or history. Can select stocks and **request copies** from the PI. |
| *Pending / Disabled* | No access (waiting for approval / access removed). |

Admins change anyone's role in **Admin → Users**.

---

## Setup (about 20 minutes, one time)

### 1. Create a Firebase project
The Firebase console changes its menus from time to time; if a name below doesn't match, look for the closest one.

1. Go to <https://console.firebase.google.com> → **Create a project** (e.g. `flystock-mylab`). Google Analytics is not needed.
   - Tip: if your institution's Google account isn't allowed to create cloud projects (you get a "permission" or
     "organization policy" error), create the project with a personal Gmail. Lab members can still sign in to FlyStock
     with their institutional accounts.
2. **Authentication** → **Get started** → **Sign-in method** → **Google** → enable → choose a support e-mail → **Save**.
3. **Databases & Storage → Firestore** (older consoles: *Build → Firestore Database*) → **Create database**:
   - Edition: **Standard**. Enterprise isn't in the free plan; ignore the banner advertising "Pipelines".
   - Database ID: leave it as **`(default)`**. The app uses the default database.
   - Location: the one closest to you (e.g. `southamerica-east1`, `europe-west1`, `nam5`). It can't be changed later.
   - Rules: **Start in production mode**. FlyStock's own rules replace them when you deploy.
4. **Project settings** (gear icon) → **Your apps** → the **`</>`** (Web) icon. Nickname `FlyStock`, tick
   **Also set up Firebase Hosting**, then **Register app**. Copy the `firebaseConfig` block that is shown (you can find it
   again later under *Your apps → SDK setup and configuration → Config*). Click **Next** through the remaining screens.

### 2. Configure the app
Download this repository (green **Code** button → **Download ZIP**) and unzip it. Then edit these files with any
text editor:

| File | What to change |
|---|---|
| `public/config.js` | Paste the `firebaseConfig` values from step 1.4. |
| `firestore.rules` | Replace `YOUR_ADMIN_EMAIL@example.com` with **your** Google account e-mail. That account becomes admin on its first sign-in; everyone else starts as *pending*. You can list several e-mails: `['a@x.org', 'b@x.org']`. |
| `.firebaserc` | Replace `YOUR-FIREBASE-PROJECT-ID` with your project ID. |
| `backup/FlyStockBackup.gs` | *(only for the weekly Drive backup)* Set `PROJECT_ID`. |

The values in `config.js` are not secret: Firebase designs them to be public, and your data is protected by
`firestore.rules`. Still, **don't push your configured copy to a public repository** if you'd rather not publish your
e-mail address. Keep it in a private folder or a private repository.

### 3. Deploy
Install the Firebase command-line tool.

- **Linux or Mac**, using the stand-alone installer (no Node.js needed):

  ```bash
  curl -sL https://firebase.tools | bash
  ```

- **Windows** (or if you already have [Node.js](https://nodejs.org)):

  ```bash
  npm install -g firebase-tools
  ```

Then open a terminal **inside the unzipped folder** (the one containing `firebase.json`) and run:

```bash
firebase login
```

```bash
firebase deploy --only hosting,firestore
```

Deploying only updates the app's files and the permission rules. **It never changes or deletes the stocks
stored in the database**, so you can safely deploy updates later.

The app is now live at `https://YOUR-PROJECT-ID.web.app`. Open it, sign in with your admin account, then
go to **Admin** to set the lab name, code prefix, locations and flip intervals.

### 4. Invite the lab
Send the link to the lab (and to collaborators who should see your catalog). Each person signs in with Google and
appears in **Admin → Users** as *pending*. Click **Approve as user** or **as viewer**, or pick any role from the list.

**Install on phones:** Android/Chrome: menu → *Install app* / *Add to Home screen*.
iPhone/Safari: Share → *Add to Home Screen*.

---

## Notifications

There are three levels. Each person picks *my stocks / all stocks / none* in **Me → Flip reminders**.

1. **Built-in, no setup:** the dashboard, the badge on the app icon and a notification when the app is opened.
2. **Push notifications even when the app is closed (recommended):**
   - Firebase console → Project settings → **Cloud Messaging** → *Web Push certificates* → **Generate key pair**.
     Paste the key into `vapidKey` in `public/config.js`.
   - Upgrade the project to the **Blaze** (pay-as-you-go) plan. A lab-sized app stays within the free quota,
     but Google requires a card for scheduled functions. You can set a budget alert of e.g. US$1.
   - Deploy the daily reminder function. It runs every day at 08:00 (São Paulo time by default; see [Adapting to your lab](#adapting-to-your-lab)).
     ```bash
     cd functions && npm install && cd ..
     ```
     ```bash
     firebase deploy
     ```
   - Each person opens **Me → Enable notifications on this device** on every phone/computer they want reminders on.
3. **Daily e-mail (optional):** this needs the daily reminder function from step 2, which requires the
   Blaze plan. Then install the **"Trigger Email from Firestore"** extension
   (Firebase console → Extensions) with your SMTP details and collection `mail`. Then tick
   *Allow daily e-mail summaries* in **Admin**. Each person can opt in on **Me**.

---

## Backups

### Download a backup (any time)
**Admin → Backups → Download full backup (Excel).** The file has every stock (including archived), the complete
history and the member list.

### Automatic weekly backup and copy-request e-mails (free, ~5 minutes, once)
A small Google Apps Script, running on Google's servers (it works even if nobody opens FlyStock), does two jobs.
It doesn't need a paid Firebase plan.
- **Every Monday at about 03:00** it copies everything into a Google Sheet in your Drive.
- **Every 5 minutes** it e-mails new **copy requests** to the PI and tells requesters when you answer them
  (see [Copy requests by e-mail](#copy-requests-by-e-mail)).

1. Sign in to <https://script.google.com> with the **Google account that created the Firebase project**, then click **New project**.
2. Replace the editor's content with [`backup/FlyStockBackup.gs`](backup/FlyStockBackup.gs). At the top, set
   `PROJECT_ID` to your Firebase project ID.
3. **Project Settings** (gear icon) → tick **Show "appsscript.json" manifest file in editor**. Back in the editor,
   replace `appsscript.json` with [`backup/appsscript.json`](backup/appsscript.json).
4. Save. Choose the function **`installEverything`** and click **Run**. Google asks for permission, so click **Allow**.
   (Choose `installWeeklyBackup` instead if you only want the backup.)
   If you see "Google hasn't verified this app", that's normal for your own script: click *Advanced → Go to … (unsafe)*.
5. A spreadsheet called **FlyStock backup** appears in your Drive. **Admin → Backups** in the app now shows the date
   of the last backup, and turns yellow if no backup has run for more than 8 days.

The backup sheet has these tabs:
- **Stocks:** current list.
- **Stocks YYYY-MM-DD:** weekly snapshots; the last 8 are kept.
- **History:** every logged action. New entries are added each week.
- **Members.**
- **Backup log.**

The script never overwrites a good backup with an empty one.

If step 4 fails with *"Cloud Firestore API has not been used in project …"*: in the Apps Script editor go to
Project Settings → *Google Cloud Platform (GCP) Project* → **Change project** and enter your Firebase project's number
(Firebase console → Project settings → *Project number*), then run `installEverything` again.

### Copy requests by e-mail
When a viewer requests copies, the request appears in **Requests** (admins; the badge shows how many are waiting).
With the script above installed:
- **Within ~5 minutes** an e-mail goes to the addresses in **Admin → Lab settings → "Copy requests are e-mailed to"**,
  or to all admins if that's empty. It contains the requester's name and e-mail, the stocks (code, name, genotype) and
  their message. **Replying goes straight to the requester.**
- When you click **Mark as done** or **Decline** in FlyStock (optionally with a message), the requester is told by e-mail.

E-mails are sent from the Google account that installed the script, within Gmail's daily limit (about 100 a day for
personal accounts, more for institutional ones).


### Restoring
Download the backup sheet as Excel (Google Sheets: *File → Download → .xlsx*), or use a file from *Download full
backup*. Then go to **Admin → Import a spreadsheet**, choose the file and pick **"Keep the codes from my spreadsheet"**.

What comes back:
- **Restored:** stocks with their codes, locations, last-flip dates and archived status.
- **Not restored:** the history log and nursery details (the history stays in the backup file for reference).

---

## How FlyStock keeps database reads low
Firebase's free plan allows 50,000 document reads per day. FlyStock is built to use only a small part of that:

- **Each device keeps a local copy** of the stocks, so re-opening the app only downloads **stocks that changed since
  the last visit**. In testing with 300 stocks:
  - first visit on a new device: 291 reads (archived stocks excluded);
  - re-opening: **1 read**;
  - re-opening after colleagues made changes: **4 reads**.
- **Archived stocks are only downloaded when someone asks for them** (status filter "Archived"/"All", a QR code of
  an archived stock, export or backup).
- **History loads in pages:** 20 entries per stock and 50 on the Activity page, with "show more" buttons.
- **The local copy checks itself.** Each device does a full refresh at most once a week, and immediately if its
  local copy looks incomplete (e.g. the browser data was cleared).
- **Deleted stocks leave a tiny marker** so every device learns about the deletion. Only admins can delete.

A lab with 300 stocks and 10 members should typically stay well below 5% of the free daily allowance.

## Import an existing spreadsheet
**Admin → Import a spreadsheet** (or **Import** in the sidebar). Every lab's spreadsheet looks different, so the
importer doesn't need any particular layout:

1. **Upload** an Excel (.xlsx/.xls), OpenDocument (.ods) or CSV file, or copy cells from Excel/Google Sheets and **paste** them.
   - Title rows above the header are fine: FlyStock finds the header row, and you can change it.
   - With several sheets it picks the biggest one. "Instructions"/"Leia-me" sheets are ignored.
2. **Match columns.** FlyStock guesses each match from the column name (English and Portuguese,
   e.g. *Genótipo, Estufa, Caixa, Última troca, Responsável, BDSC #*). You fix any it got wrong.
   - Several columns can go to the same field: *Box* + *Slot* → Position, or *Comments* + *Phenotype* → Notes.
   - Columns you don't need are ignored. The matches are remembered for the lab's next import.
3. **Options.**
   - Codes: generate new FlyStock codes (the old number is kept as a searchable **Previous ID**), or keep your codes.
   - Date order: day/month vs month/day, detected from your data when it can be.
   - Defaults for empty cells (location, temperature, responsible person, type).
   - What to assume when the last-flip date is missing.
   - Skip duplicates.
4. **Preview** every row before importing. Problems are flagged (unreadable dates, unknown people, repeated IDs, rows
   with no name or genotype), and you can show only the rows with problems.
5. **Import.** It's fast even for thousands of rows. Every import is listed under *Previous imports* with
   **Undo import**, which removes exactly the stocks that import created.

How values are read:
- **People:** e-mail or name, and a unique first name also works. People who haven't joined yet are kept as text
  and can be linked later via Edit.
- **Status:** *dead / lost / morto / descartado…* → archived.
- **Type:** *student / aluno / personal…* → personal copy.
- **Temperature:** "25 °C", 18, RT.
- **Dates:** real Excel dates, 2026-11-20, 20/11/2026.

**Template:** *Template (Excel)* downloads a workbook with all the columns, three example rows and an
**Instructions** sheet that explains each column and the accepted values. There's also a CSV version.

## Adapting to your lab
Everything lab-specific is set **inside the app** (Admin → Lab settings): lab name, stock-code prefix,
locations, flip intervals per temperature, nursery schedule. Only time zones are set in files:

- `functions/index.js`: the time and time zone of the daily reminder (`schedule`, `timeZone`) and the Cloud
  Functions `region` (choose one near your Firestore location). Only needed if you use push/e-mail reminders.
- `backup/appsscript.json`: `timeZone` for the weekly backup script.

Time zone names use the standard list, e.g. `Europe/London`, `America/New_York`, `America/Sao_Paulo`.

## Contributing
Bug reports and improvements are welcome. Please open an issue or a pull request. The app is plain
HTML/CSS/JavaScript with no build step, so you can edit the files in `public/` directly and test with the Firebase
emulators (below).

## How to cite
If you use FlyStock, please cite:

> Barbosa, G. O. (2026). *FlyStock: a free web app for managing Drosophila stock collections* [Computer software].
> Zenodo. https://doi.org/10.5281/zenodo.24605635

This DOI always points to the latest version. To cite a specific version, use its own DOI from the
[Zenodo record](https://doi.org/10.5281/zenodo.24605635) (for example, version 1.0.0: https://doi.org/10.5281/zenodo.24605636).

GitHub's **"Cite this repository"** button (right side of the repository page) gives this citation in APA and BibTeX formats.

## Funding
FlyStock was supported by the National Council for Scientific and Technological Development (CNPq) and the Ministry of Science, Technology and Innovation (MCTI), Brazil, through the RENAMA 2026 call (process no. 402637/2026-7; principal investigator: Helena Maria Marcolla Araujo), project "Rede de pesquisa e inovação em modelo animal Drosophila melanogaster como Nova Metodologia de Abordagem (NAM) para o estudo de doenças humanas de base genética".

*Este trabalho contou com o apoio do Conselho Nacional de Desenvolvimento Científico e Tecnológico (CNPq) e do
Ministério da Ciência, Tecnologia e Inovação (MCTI), por meio da Chamada RENAMA 2026 (Processo nº 402637/2026-7;
solicitante: Helena Maria Marcolla Araujo), projeto "Rede de pesquisa e inovação em modelo animal Drosophila melanogaster
como Nova Metodologia de Abordagem (NAM) para o estudo de doenças humanas de base genética".*

## License
[MIT](LICENSE): free to use, change and share, including for other labs and institutions.

## Testing locally
Set `useEmulators: true` in `config.js` and run `firebase emulators:start`. Then open http://127.0.0.1:5000.

## Project layout
```
public/            the web app (no build step: plain HTML/CSS/JS modules)
  config.js        ← your Firebase keys
  js/data.js       data model & all operations (codes, flips, nursery, copies, log)
  js/views/*.js    pages (dashboard, stocks, stock detail, nursery, activity, admin, import, profile, labels,
                   catalog and requests for viewers/copy requests)
  sw.js            offline cache + background push
firestore.rules    server-side permissions (roles)  ← your admin e-mail
backup/            Google Apps Script for the automatic weekly Drive backup
functions/         optional daily reminder (push + e-mail)
LICENSE            MIT license
```

## Updating an existing installation
Download the latest version, keep your own `public/config.js`, `firestore.rules` (your admin e-mail), `.firebaserc`
and `backup/FlyStockBackup.gs` settings, then run `firebase deploy --only hosting,firestore`. Your stocks are never
touched by a deploy.

After deploying, people get the new version the next time they open FlyStock; it reloads itself once. The version
number is shown under your name in the sidebar and on the **Me** page. If a device still shows an old version, clear
the site's stored data in the browser (site settings → *Clear data*). Stocks are not affected; you just sign in again.

When updating **to the version with roles** (User / Viewer, copy requests):
- Existing lab members keep the role **User**, which now has the new limits: on lab stocks only notes and copies.
- The viewers' catalog is built automatically the first time an admin opens the app afterwards.
- To get request e-mails, paste the new `backup/FlyStockBackup.gs` and `backup/appsscript.json` into your script
  (keep your `PROJECT_ID`), then run **`installEverything`** once and allow the new "send e-mail" permission.

## Data model (Firestore)
- `users/{uid}`: name, email, role (`admin|user|viewer|pending|disabled`), notify prefs, push tokens
- `stocks/{id}`: code, name, genotype, kind (`lab|personal`), status (`active|nursery|archived|deleted`, where
  `deleted` is a small marker left by a deletion), location,
  position, temperature, flipIntervalDays, lastFlipped, nextFlipDue, ownerUid, parentId/parentCode, nursery{…}, health…
- `events/{id}`: activity log (stockId, type, note, details, by, at)
- `imports/{id}`: import history (file, who, count, column mapping) — used for undo
- `catalog/{id}`: genotype-only copy of each living lab stock (what viewers see), kept in sync by admins' devices
- `requests/{id}`: copy requests (requester name and e-mail, stocks, message, status, answer)
- `settings/lab`, `settings/backup` (last automatic backup), `counters/stocks`
