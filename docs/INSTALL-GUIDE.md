# Installing FlyStock in your lab: step-by-step guide

*[Versão em português](GUIA-INSTALACAO.md) · Printable PDF: [English](FlyStock-installation-guide.pdf) · [Português](FlyStock-guia-de-instalacao.pdf)*

This guide is for people with **no programming experience**. You don't need to write or edit any code.
You will click through a few websites, download one file, and type **three short commands** that you can copy
from this page.

**Time needed:** about 45 minutes, once.
**Cost:** free. Each lab runs FlyStock on its own free Google Firebase account; nothing is shared with other labs.

### What you need
- A **Google account** for the person who will manage FlyStock (the PI or lab manager).
  If your institution's Google account gives errors in Part 1, use a personal Gmail; see the tip there.
- A computer with **Windows, Mac or Linux** and an internet connection.

### The plan
| Part | What you do | Time |
|---|---|---|
| [1](#part-1--create-a-firebase-project) | Create a free Firebase project (where FlyStock will live) | 5 min |
| [2](#part-2--turn-on-sign-in-with-google) | Turn on "Sign in with Google" | 2 min |
| [3](#part-3--create-the-database) | Create the database | 3 min |
| [4](#part-4--register-flystock-and-copy-its-settings) | Register FlyStock and copy its settings | 3 min |
| [5](#part-5--download-your-ready-made-flystock) | Download FlyStock already set up for your lab | 2 min |
| [6](#part-6--publish-flystock) | Publish FlyStock on the internet (3 commands) | 15 min |
| [7](#part-7--first-sign-in-and-lab-setup) | First sign-in and lab setup | 10 min |
| [8](#part-8--weekly-backup-and-request-e-mails-recommended) | Weekly backup and copy-request e-mails (recommended) | 5 min |

> **Tip:** the Firebase website sometimes renames its menus or shows them in your language. If a button in this guide
> doesn't match exactly, look for the closest one. The order of the steps is what matters.

---

## Part 1 – Create a Firebase project
Firebase is Google's free service that will store your stocks and host the app.

1. Go to **<https://console.firebase.google.com>** and sign in with the PI's / lab manager's Google account.
2. Click **"Create a project"** (or **"Add project"**).
3. **Project name:** something like `smith-lab-flies`. Below the name, Firebase shows the **project ID**; your app's
   address will be `https://<project-ID>.web.app`. Click **Continue**.
4. If asked about **Gemini** or **Google Analytics**, you can turn them **off**; FlyStock doesn't need them.
   Click **Continue / Create project** and wait about a minute.
5. Click **Continue** when it says the project is ready.

✅ **You should see:** your project's overview page in the Firebase console.

> **Tip – "permission denied" or "organization policy" errors:** some universities don't allow their Google accounts to
> create cloud projects. Use a **personal Gmail** for the Firebase project instead. Lab members can still sign in to
> FlyStock with their university accounts; only the person managing the project needs the personal account.

---

## Part 2 – Turn on "Sign in with Google"
1. In the left menu, open **Authentication** (it may be under **Build** or **Security**). Click **Get started**.
2. Open the **Sign-in method** tab and click **Google**.
3. Switch **Enable** on, choose your e-mail as **Project support email**, then click **Save**.

✅ **You should see:** "Google" listed as **Enabled**.

---

## Part 3 – Create the database
1. In the left menu, open **Databases & Storage → Firestore** (older consoles: **Build → Firestore Database**).
   Click **Create database**.
   - You may see a banner about **"Pipelines"** or the **Enterprise** edition: **ignore it**.
2. **Edition:** choose **Standard**. Enterprise is not free.
3. **Database ID:** leave it as **`(default)`**. Don't type a name; FlyStock looks for the default database.
4. **Location:** choose the one **closest to your lab**, for example `southamerica-east1 (São Paulo)`,
   `europe-west1 (Belgium)` or `nam5 (United States)`. This can't be changed later, but any choice works.
5. **Security rules:** choose **Start in production mode**. FlyStock replaces these rules with its own in Part 6.
6. Click **Create** and wait a minute.

✅ **You should see:** an empty database page. That's correct: FlyStock fills it in later.

> If Firebase asks for a **credit card or a plan upgrade** at this point, go back: you probably chose Enterprise or typed a
> database ID.

---

## Part 4 – Register FlyStock and copy its settings
1. At the top of the left menu, click the **⚙️ gear icon → Project settings**.
2. Scroll down to **Your apps** and click the round **`</>`** icon (Web).
3. **App nickname:** `FlyStock`. Tick **"Also set up Firebase Hosting for this app"** (keep the suggested site).
   Click **Register app**.
4. The next screen shows a block of code starting with `const firebaseConfig = {`. **Select that block, from
   `const firebaseConfig = {` down to `};`, and copy it** (Ctrl+C, or ⌘+C on a Mac). If you see `npm install` at the top,
   choose the **"Use a `<script>` tag"** option first; any option shows the same block.
5. Click **Next** on the remaining screens, then **Continue to console**. You don't need to install anything they mention.

> Lost the block? It's always available under **⚙️ Project settings → Your apps → FlyStock →
> SDK setup and configuration → Config**.

These values are **not secret**: Firebase is designed for them to be public, since they end up inside the web page anyway.
Your data is protected by FlyStock's permission rules.

---

## Part 5 – Download your ready-made FlyStock
1. Open the **FlyStock setup page: <https://guiolive-spot.github.io/flystock-app/setup.html>**
2. **Box 1:** paste the `firebaseConfig` block you copied in Part 4. A green line confirms your project.
3. **Box 2:** type the **Google e-mail of the lab admin**, the account the PI or manager will sign in with.
   Several e-mails can be separated with commas.
4. **Box 3:** check the time zone (it's filled in from your computer).
5. Click **Download my FlyStock**. You get a file called **`flystock.zip`**.
6. **Unzip it:**
   - **Windows:** right-click `flystock.zip` → **Extract All…** → **Extract**.
   - **Mac:** double-click `flystock.zip`.
   - **Linux:** right-click `flystock.zip` → **Extract Here**.

✅ **You should see:** a folder called **`flystock`** containing `firebase.json`, `firestore.rules`, a `public` folder and a few
others. This folder is your lab's FlyStock.

> **Keep `flystock.zip` somewhere safe**, for example in your Google Drive. The setup page also remembers your answers on
> this computer, which makes updating later a single click.

---

## Part 6 – Publish FlyStock
Now you put FlyStock on the internet using Firebase's own tool. You only type three commands, and each one is shown below,
ready to copy.

> **What's a terminal?** A window where you type commands instead of clicking. Copy a command from this page, paste it
> into the window and press **Enter**.
> Paste: **Windows** right-click in the window, or Ctrl+V; **Mac** ⌘+V; **Linux** Ctrl+Shift+V.

### 6.1 Get the Firebase tool and open it in your FlyStock folder

<details open>
<summary><b>Windows</b></summary>

1. Download the Firebase tool for Windows: **<https://firebase.tools/bin/win/instant/latest>**
   (a file called `firebase-tools-instant-win.exe`). Nothing needs to be installed.
2. Double-click the downloaded file.
   - If Windows says **"Windows protected your PC"**, click **More info → Run anyway**. It is Google's official tool.
   - A black window opens. If it asks you to sign in to Google or whether to send usage data, follow the questions
     (answering **Y** or **n** to the usage question is up to you).
3. In that black window, go to your FlyStock folder: type `cd /d ` (with a space at the end), then **drag the
   `flystock` folder from File Explorer onto the black window**, and press **Enter**.

</details>

<details>
<summary><b>Mac</b></summary>

1. Open **Terminal** (press ⌘+Space, type `Terminal`, press Enter).
2. Copy this command, paste it into Terminal and press **Enter**:

   ```bash
   curl -sL https://firebase.tools | bash
   ```

   When it asks for your **password**, type your Mac login password and press Enter.
   Nothing appears while you type the password; that's normal.
3. Go to your FlyStock folder: type `cd ` (with a space at the end), then **drag the `flystock` folder from Finder onto
   the Terminal window**, and press **Enter**.

</details>

<details>
<summary><b>Linux</b></summary>

1. Open the **`flystock` folder** in your file manager, right-click on an empty area inside it and choose
   **"Open in Terminal"**.
2. Copy this command, paste it and press **Enter**. Type your password if asked; nothing appears while you type, which
   is normal.

   ```bash
   curl -sL https://firebase.tools | bash
   ```

</details>

**Check you're in the right place:** type this and press Enter:

```bash
firebase --version
```

It should print a version number (for example `14.2.0`). If it says "command not found", see [Troubleshooting](#troubleshooting).

### 6.2 Sign in to Firebase
```bash
firebase login
```
A browser window opens. Choose the **same Google account you used in Part 1** and click **Allow**.
Come back to the terminal; it says **"Success! Logged in as …"**.
(If no browser opens, use `firebase login --no-localhost` and follow the instructions it prints.)

### 6.3 Publish
```bash
firebase deploy --only hosting,firestore
```
This takes about a minute. At the end you should see:

```
✔  Deploy complete!
Hosting URL: https://<your-project-ID>.web.app
```

🎉 **That address is your lab's FlyStock.** Bookmark it and share it with your lab.

---

## Part 7 – First sign-in and lab setup
1. Open your FlyStock address (the Hosting URL) and click **Sign in with Google**, using the **admin e-mail from Part 5**.
   You are the administrator automatically: the menu shows **Admin**, **Import** and **Requests**.
2. **Admin → Lab settings:** enter your lab name, **stock code prefix** (e.g. `DM` gives codes `DM-0001`;
   **set this before adding stocks**), your incubators/locations, and flip intervals per temperature. Click **Save settings**.
3. **Add your stocks:**
   - **From a spreadsheet:** **Import** → *Choose file* → check the column matches and the preview → **Import**.
     *Template (Excel)* gives you a ready-made sheet if you're starting from scratch.
   - **One by one:** **Stocks → New stock**.
4. **Invite people:** send them your FlyStock address. They sign in with Google and wait for approval. In
   **Admin → Users**, click **Approve as user** (lab members) or **as viewer** (collaborators who should only see
   genotypes and request copies).

| Role | Can do |
|---|---|
| **Admin** | Everything: stocks, users, settings, import, backups, requests |
| **User** | See all stocks; add notes and make copies of lab stocks; fully manage their own copies |
| **Viewer** | See the genotype catalog and request copies |

5. **On phones:** open the address and sign in.
   - **Android (Chrome):** menu **⋮ → Install app** / **Add to Home screen**.
   - **iPhone (Safari):** **Share → Add to Home Screen**.

---

## Part 8 – Weekly backup and request e-mails (recommended)
A small free Google script:
- **copies everything into a Google Sheet in your Drive every week** (your safety net);
- **e-mails you copy requests from viewers** and tells them when you answer.

1. Go to **<https://script.google.com>** with the **same Google account as Part 1**, then click **New project**.
   Rename it to `FlyStock backup`.
2. In your `flystock` folder, open **`backup/FlyStockBackup.gs`** with a text editor (Windows: Notepad; Mac: TextEdit;
   Linux: Text Editor). Select all, copy, and **paste it into the script editor**, replacing what's there.
   Your project ID is already filled in.
3. Click **⚙️ Project Settings** (left side) and tick **Show "appsscript.json" manifest file in editor**.
   Back in the **Editor** (`< >` icon), click **`appsscript.json`** and replace its content with the file
   **`backup/appsscript.json`** from your folder.
4. **Save** (Ctrl+S / ⌘+S). In the toolbar, choose the function **`installEverything`** and click **Run**.
5. Google asks for permission: **Review permissions** → choose your account. If it says **"Google hasn't verified this
   app"**, click **Advanced → Go to FlyStock backup (unsafe)**: it's your own script. Then click **Allow**.

✅ **You should see:**
- **"Backup OK"** in the log at the bottom;
- a spreadsheet called **FlyStock backup** in your Google Drive;
- in FlyStock, **Admin → Backups** shows a green **OK**.

---

## Updating FlyStock later
When a new version is announced:
1. Open the **[setup page](https://guiolive-spot.github.io/flystock-app/setup.html)** on the same computer. Your answers
   are remembered. Click **Download my FlyStock** and unzip it, replacing the old `flystock` folder.
2. Open the terminal in the folder as in **Part 6.1** and run:

   ```bash
   firebase deploy --only hosting,firestore
   ```

**Your stocks are never touched by an update**; only the app itself changes. People get the new version the next time
they open FlyStock. Their version number is shown under their name in the menu.
If the update notes say the **backup script** changed, repeat Part 8, steps 2–5.

---

## Troubleshooting
| What you see | What to do |
|---|---|
| **`firebase: command not found`** (Mac/Linux) or **not recognized** (Windows) | Mac/Linux: close the terminal, open it again and retry; if it still fails, run the install command from Part 6.1 again. Windows: use the black window opened by `firebase-tools-instant-win.exe`, not a normal Command Prompt. |
| **`Not in a Firebase app directory`** | The terminal isn't in your `flystock` folder. Repeat the `cd` step in Part 6.1. If you unzipped into a folder inside another `flystock` folder, drag the inner one. |
| **`HTTP Error: 403`** / **"permission"** during deploy | You signed in to the terminal with a different Google account. Run `firebase logout`, then `firebase login` with the account from Part 1. |
| **"Firestore database not found"** or an error about **`(default)`** during deploy | Part 3 wasn't finished, or the database got another ID. Create the database again with ID `(default)`. |
| Signing in shows **"auth/unauthorized-domain"** or does nothing | Use the exact address shown after deploy (`…web.app`). If you use another address, add it under **Authentication → Settings → Authorized domains**. |
| The admin sees **"Waiting for approval"** | The e-mail you signed in with is not the one typed in Part 5 (check for typos or a different account). Download again from the setup page with the right e-mail, then repeat Part 6.3. |
| After an update, the app still looks old | Close FlyStock and open it again. If needed, clear the site's data once: Chrome → icon left of the address → **Site settings → Delete data**. |
| A **viewer sees no stocks** | As admin: **Admin → Rebuild viewer catalog**. If it says "permission denied", run the deploy command from Part 6.3 again. |
| Backup script: **"Cloud Firestore API has not been used in project …"** | In the script editor: **⚙️ Project Settings → Google Cloud Platform (GCP) Project → Change project**, enter your Firebase **project number** (⚙️ Project settings in Firebase), then run `installEverything` again. |
| Something else | Copy the exact error message and [open an issue on GitHub](https://github.com/guiolive-spot/flystock-app/issues). |

---

## Words used in this guide
- **Firebase:** Google's service that stores your data and hosts the app (free at lab scale).
- **Project:** your lab's own space in Firebase. Each lab has its own, completely separate from other labs.
- **Deploy / publish:** sending the app to Firebase so it's available at your web address.
- **Terminal:** a window for typing commands.
- **ZIP:** a single file containing a folder; "unzip" or "extract" turns it back into a folder.
