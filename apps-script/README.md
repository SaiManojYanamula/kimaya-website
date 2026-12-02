# Kimaya Hospital appointment backend: Google Apps Script setup

```
Visitor's browser ──JSON POST──► /api/appointment (Vercel function) ──HMAC-signed──► Apps Script doPost ──► Google Sheet › Enquiries
```

- **Website half:** `api/appointment.js` and `server/appointment-api.js`. Validation is shared with the popup form in `src/scripts/shared/appointment-validation.js`.
- **Google half:** `apps-script/Code.gs` (this folder).

The browser never talks to Google, and it can't choose the spreadsheet, the tab or the mode.

**Production only.** There is no test tab and no test mode. A row is written only when all of these are true:
- the Apps Script property `API_MODE` is `PRODUCTION`;
- the Vercel variable `APPOINTMENT_API_MODE` is `PRODUCTION`;
- the request reaches a **Vercel Production** deployment;
- the request comes from an approved production domain: `kimayahospitals.com`, `www.kimayahospitals.com`, or the project's production `*.vercel.app` domain.

In every other case the form sends nothing and tells the visitor: *"your request has NOT been sent, please call 9550001640"*.

Automated tests (`npm test`) run the real `Code.gs` against a **simulated** spreadsheet. They never contact Google.

> ⚠️ Do **not** submit test enquiries to the real sheet from a development machine. Every row in `Enquiries` is treated as a real patient request.

---

## 1. Spreadsheet

1. Create a Google Sheet owned by a **hospital** Google account, not a vendor's or an individual's account.
2. Name it exactly: **`Kimaya Hospital - Appointment Enquiries`**. The script refuses any other name.
3. Rename the first tab to exactly: **`Enquiries`**.
   - Do **not** create a `Test_Enquiries` tab.
   - The script only ever reads or writes `Enquiries`.
4. Type these nine headers into **A1:I1**, exactly as shown (same spelling, capitals and spaces):

| A | B | C | D | E | F | G | H | I |
|---|---|---|---|---|---|---|---|---|
| Submission ID | Submitted At (IST) | Status | Doctor Name | Full Name | Phone Number | Preferred Date | Source Page | Duplicate Of |

5. Share the sheet only with the staff who handle appointments. It contains patient names and phone numbers.
6. Recommended: **File › Settings › Time zone → (GMT+05:30) India Standard Time.**

## 2. Generate a new secret (Kimaya only)

Generate it on your own computer:

```
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

- The output is 43 characters.
- **Never reuse the Samhitha or Juhul secret.**
- Never paste it into chat, email or a ticket, and never commit it to Git.
- You'll paste the same value into Apps Script (step 3) and Vercel (step 6).

## 3. Apps Script code and Script Properties

1. In the spreadsheet, open **Extensions › Apps Script**. This creates a Kimaya-only Apps Script project bound to this sheet.
2. Delete everything in `Code.gs`, paste the full contents of `apps-script/Code.gs` from this repository, and **Save**.
3. Open **Project Settings (⚙) › Script Properties › Add script property**, and add exactly these three:

| Property | Value |
|---|---|
| `API_MODE` | `PRODUCTION` |
| `API_SECRET` | The secret from step 2 |
| `SPREADSHEET_ID` | The ID from the sheet URL: `docs.google.com/spreadsheets/d/`**`<SPREADSHEET_ID>`**`/edit` |

4. Open **Project Settings** and set **Time zone** to `(GMT+05:30) India Standard Time`.

## 4. Verify the setup (read-only)

1. In the editor, select the function **`verifyAppointmentApiSetup`**, then click **Run**.
2. The first time, Google asks for permission. Review it and allow access with the **hospital** account. The script needs to view and manage this spreadsheet, and to run as a web app.
3. **Execution log** should show:

```
{"evt":"kimaya_appointment_api_setup_ok","mode":"PRODUCTION","sheet":"Enquiries","headers":9,"key_id":"xxxxxxxx"}
```

This check **writes nothing**. If it shows an error, fix the property, spreadsheet name, tab name or header it names. `Code.gs` refuses to write anything until this passes.

Note down the 8-character `key_id`. It isn't secret; it lets you confirm that Vercel uses the same secret (step 6) without revealing either value.

## 5. Deploy the web app

1. Click **Deploy › New deployment**. Under **Select type** (⚙), choose **Web app**.
2. **Description:** `Kimaya appointment API v1`.
3. **Execute as:** **Me** (the hospital account that owns the sheet).
4. **Who has access:** **Anyone**.
   - This is needed so the Vercel server can call it without a Google login.
   - Requests without a valid HMAC signature, with a timestamp more than 5 minutes off, or with a reused nonce are rejected **before** the sheet is opened.
   - Visiting the URL in a browser only returns `method_not_allowed`.
5. Click **Deploy**, then copy the **Web app URL**. It ends in **`/exec`**. Don't use the `/dev` URL.

**After any later change to `Code.gs`:** go to **Deploy › Manage deployments**, click the pencil (edit) on the existing deployment, set **Version** to **New version**, then **Deploy**. This keeps the same `/exec` URL. Creating a *new* deployment instead would change the URL.

## 6. Vercel environment variables (server-only, Production only)

Set these in **Vercel › kimaya-website › Settings › Environment Variables**, on the **Production** environment only:

| Variable | Value |
|---|---|
| `APPS_SCRIPT_URL` | The `/exec` URL from step 5 |
| `APPS_SCRIPT_API_SECRET` | The secret from step 2. Mark it **Sensitive**. |
| `APPOINTMENT_API_MODE` | `PRODUCTION` |

- These are **not** `VITE_` variables. They are read only by the server function and never reach the browser bundle.
- Don't add them to the Preview or Development environments. Even if you did, non-production deployments refuse to write.
- Keep **Settings › Environment Variables › "Automatically expose System Environment Variables"** enabled (the default). The function uses `VERCEL_ENV` and `VERCEL_PROJECT_PRODUCTION_URL` to confirm it's running on Production.
- Changes apply only to deployments built **after** the change, so redeploy Production afterwards.

**To confirm the two secrets match without revealing them:**
- `verifyAppointmentApiSetup` logs a `key_id` (step 4).
- If a submission is rejected for authentication, the Vercel runtime log line `upstream_unauthorized` includes the website's `key_id`.
- If the two IDs differ, the secrets differ.

## 7. Go-live check (only after hospital approval; see MIGRATION.md)

1. On the Production deployment, have **a staff member submit one request with their own name and phone number**. Never use a patient's details.
2. Expect: *"Your appointment request has been received. Reference: KIM-…"*. Exactly one row should appear in **Enquiries** with Status `New`.
3. In the sheet, mark that row as a test, or delete it.
4. Check **Apps Script › Executions** and the **Vercel › Logs**. They should show only result codes (`created`, …), never names, phone numbers or dates.

## What each column means

| Column | Content |
|---|---|
| Submission ID | `KIM-` + 16 characters; the reference the visitor sees |
| Submitted At (IST) | `yyyy-MM-dd HH:mm:ss`, India Standard Time |
| Status | `New`, or `Duplicate` when the same phone number already submitted within 30 days. The duplicate row is **still stored**. |
| Doctor Name | `Dr. Samhitha Alukur` or `Dr. Juhul Patel` |
| Full Name | As entered, with repeated spaces collapsed |
| Phone Number | International format, e.g. `+919876543210` |
| Preferred Date | `yyyy-MM-dd`: a **requested** date, not a confirmed appointment |
| Source Page | The site page the form was sent from (e.g. `/laparoscopy/hysterectomy/`), or `unknown` |
| Duplicate Of | For duplicates, the Submission ID of the first request from that phone number |

Every value is stored as plain text. Sheets hides the leading apostrophe the script adds, which stops anything typed into the form from being treated as a formula.

## Protections

| Protection | Details |
|---|---|
| Request authentication | HMAC-SHA256 signature tagged `kimaya-appt-v1`, ±5-minute timestamp window, one-time nonce (replays rejected) |
| Response authentication | Responses are signed, so the website shows success only for a genuine "row written" reply |
| Production-only | `API_MODE=PRODUCTION`, `APPOINTMENT_API_MODE=PRODUCTION`, Vercel Production, approved domain. Any mismatch means no write. |
| Fail closed | Wrong properties, spreadsheet name, tab or headers mean no write |
| Concurrency | LockService wraps the replay check, idempotency, rate limits, duplicate check and write |
| Idempotency | A retry or double click with the same key returns the original reference and never creates a second row |
| Confirmed writes | Success only after the row is written, flushed and read back |
| Rate limits | 5 per 10 minutes and 20 per 6 hours per visitor (hashed IP; the IP itself is never sent or stored); 3 per 6 hours per phone number; 60 per 10 minutes overall; plus 8 per 10 minutes per server instance |
| Spam | Hidden honeypot field and a minimum time between opening the form and sending it |
| Formula injection | Every cell is written as text; names, phone numbers, dates and source pages are also validated on both sides |
| Logging | Result codes and timings only: never names, phone numbers, dates, doctors, IP addresses or secrets |

## Rotating the secret

1. Generate a new secret (step 2).
2. Update `API_SECRET` in Apps Script and `APPS_SCRIPT_API_SECRET` in Vercel Production.
3. Redeploy Production on Vercel.

Between the two updates, submissions are refused. The visitor sees "not sent, please call" and nothing is written.
