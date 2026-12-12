# Kimaya Hospital website: migration to hospital-owned GitHub and Vercel

**Status (30 Nov 2026):** ready for a **protected Vercel preview**. **Not ready for production cutover**; see [Blockers](#12-blockers).

Branch `migration/vercel-setup`. Production domain `https://kimayahospitals.com`. Previous vendor: Fronix.

---

## 1. Architecture and selected base

- **Stack:** static multi-page site. Plain HTML, CSS and JavaScript built with **Vite 7** (`^7.3.8`). No framework, no server, no CMS, no database.
- **Pages:** 32 HTML entry points, listed in `vite.config.js` → `build.rollupOptions.input`.
- **Shared parts:** `header.html`, `footer.html` and `home-page/welcome/welcome.html` are inserted into every page at build time by the `html-section-loader` plugin in `vite.config.js`. It replaces `<!-- HEADER_PLACEHOLDER -->`, `<!-- FOOTER_PLACEHOLDER -->` and `<!-- WELCOME_PLACEHOLDER -->`, and swaps `ROOT_PATH` for a relative path.
- **Static folders:** `images/`, `assets/` and `doctor-content/`, plus `robots.txt`, `sitemap.xml` and the Google Search Console verification file. The same plugin copies these into `dist/` after the build.
- **Base:** `origin/dev` at `d5b60f8`.
  - `main` (`32307a3`) is an early snapshot, 85 commits behind.
  - The SEO, schema, canonical and Meta-ads branches are all already in `dev`.
  - The `terms-conditions` branch is not in `dev`. It only adds a lorem-ipsum placeholder page that production never had, so it was not merged.
- **Production parity:** the live site matched a build of `dev` byte-for-byte on 31 of 32 pages. The one exception was the homepage stats block: production shows Kimaya figures, while `dev` still had Nova IVF figures. No commit contained the production figures, so production was evidently deployed from an uncommitted local copy. The production figures were copied into `index.html`; see [§8](#8-medical-statistics-requiring-hospital-approval).

### Page inventory (32)

| Section | Routes |
|---|---|
| Home, Doctors | `/`, `/doctors/` |
| Fertility | `/fertility-help/` + `infertility-assessment/`, `ivf-treatment/`, `icsi-treatment/`, `genetic-testing-pgt/`, `freezing-embryo-egg-or-sperm/` |
| Laparoscopy | `/laparoscopy/` + `hysterectomy/`, `endometriosis/`, `ovarian-cysts/`, `uterine-fibroid/`, `urogynecology/`, `prolapse-uterus/`, `urine-incontinence/`, `pelvic-reconstruction/`, `mullerian-anomalies/`, `gynec-cancers/` |
| Hysteroscopy | `/hysteroscopy/` + `polyp-removal/`, `submucous-fibroid-removal/`, `septum-removal/`, `ashermans-syndrome/`, `tcre/` |
| Cosmetic Gynecology | `/cosmetic-gynecology-cg/` + `laser-vaginal-rejuvenation/`, `electromagnetic-kegel-chair/`, `prp-labial-augmentation/`, `labioplasty/`, `hymenoplasty/`, `clitoral-hood-reduction/`, `o-shot-g-shot-treatment/`, `g-shot-treatment/`, `low-libido/`, `vaginismus/` |

Section index URLs such as `/laparoscopy/` return 404, as they do on production today. The site has no About Us, IUI, Privacy Policy, Terms or standalone appointment page. Appointments use a pop-up on every page. The site contains no links to drjuhulpatel.com, drsamhithaalukur.in or contact.kimayahospitals.com.

## 2. Vercel configuration

| Setting | Value | Where |
|---|---|---|
| Framework preset | Vite | `vercel.json` |
| Node.js | 22.x | `package.json` → `engines` |
| Install command | `npm ci` | `vercel.json` |
| Build command | `npm run build` | `vercel.json` |
| Output directory | `dist` | `vercel.json` |
| Redirects | `/Laparoscopy/*` → `/laparoscopy/*` and `/Cosmetic-Gynecology-CG/*` → `/cosmetic-gynecology-cg/*` (308, query strings kept) | `vercel.json` |
| Headers | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN` | `vercel.json` |
| Rewrites | **None.** There is deliberately no catch-all SPA rewrite, so unknown URLs return a real 404. | |

**Environment variables.** Names are listed in `.env.example`; values are never committed.

| Variable | Read by | Default | Effect |
|---|---|---|---|
| `KIMAYA_ALLOW_INDEXING` | build | unset → **no indexing** | Only the exact value `true` allows search engines to index the site. Any other value, or leaving it unset, adds `<meta name="robots" content="noindex, nofollow">` to all 32 pages and serves a robots.txt with `Disallow: /`. This applies to every build, including Vercel production deployments on `*.vercel.app`. |
| `APPS_SCRIPT_URL` | `/api/appointment` (server only) | unset → form sends nothing | The hospital's Apps Script web app `/exec` URL ([§11](#11-appointment-backend)) |
| `APPS_SCRIPT_API_SECRET` | `/api/appointment` (server only) | unset → form sends nothing | Shared HMAC secret, 32+ characters. Mark it **Sensitive**. |
| `APPOINTMENT_API_MODE` | `/api/appointment` (server only) | unset → form sends nothing | Must be `PRODUCTION`. Refused unless `VERCEL_ENV=production`. |

Set the three appointment variables on the **Production** environment only. None of them is a `VITE_` variable, so none can reach the browser bundle.

No environment variable can re-enable the old vendor integrations. That code has been removed; see [§5](#5-removed-legacy-integrations).

**Serverless function:** `api/appointment.js` (Node.js 22, `maxDuration` 30 s, in `vercel.json`). `package.json` declares `"type": "module"` so the function and the build share ES modules; the static build output is byte-identical with or without it.

## 3. Preview security requirements (mandatory)

1. **Turn on Vercel Deployment Protection (Vercel Authentication) for the project before the first deployment.** Leave it on for every preview, and for production deployments until cutover. Search engines and the public must not be able to reach preview URLs. This is mandatory, because some content still needs third-party authorization (§7).
2. **Do not set `KIMAYA_ALLOW_INDEXING` in the Preview or Development environments, or anywhere before cutover.**
3. **Set `KIMAYA_ALLOW_INDEXING=true` only on the Production environment, and only during the approved cutover of the `kimayahospitals.com` domain.** Then redeploy and confirm that `https://kimayahospitals.com/robots.txt` lists the sitemap and pages show `index, follow`. If you forget, the live site will tell search engines not to index it.
4. Never test the appointment pop-up with real patient details. Preview deployments never write to the sheet (§11), but use dummy data only. The single go-live check on Production uses a staff member's own details (`apps-script/README.md`, step 7).
5. Do not add the domain or change DNS until every production blocker in §12 is resolved.

## 4. Security audit results (30 Nov 2026)

| Check | Result |
|---|---|
| `npm audit` | **0 vulnerabilities.** Vite 4.5.14 → 7.3.8 (esbuild 0.28.2, Rollup 4). This fixed 13 Vite and 1 esbuild advisory, all affecting the local development server only. postcss, nanoid and source-map-js were also updated to patched versions. `npm audit fix --force` was not used. |
| Install scripts | Only `esbuild` (it fetches its platform binary) and `fsevents` (macOS only, optional). Both come from the npm registry with integrity hashes. |
| Node.js 22 | `npm ci`, `npm audit` and `npm run build` pass on Node 22.23.5 with no warnings. |
| Gitleaks 8.30.1: git history | 0 findings. 109 of 112 commits scanned with `--all -m`. The 3 commits not scanned add no text lines; the 33 merge commits are included. |
| Gitleaks: working tree | 0 findings |
| Gitleaks: deployment output | 0 findings, for all three build variants (default, production without the flag, indexed) |
| Secrets and environment files | No `.env`, key or credential files have ever been committed. `.vercelignore` excludes `.env*` and `.vercel/`. |
| What the output exposes | No `.git`, source maps, `package*.json`, config, partials or tracking snippets; all checked to return 404. 33 HTML, 4 CSS, 13 JS, 74 images, `robots.txt`, `sitemap.xml`, `images/readme.txt` (harmless placeholder text). |
| Patient data | No patient data, documents, spreadsheets or PDFs in the output. The only contact data is the hospital's published phone number and email. |
| Image metadata | No GPS or location data. See §7 for vendor and designer metadata. |

## 5. Removed legacy integrations

The previous vendor's integrations will not be reused. Their code and identifiers are gone from the active source; they remain only in git history. The output of every build variant contains **0 references** to them.

| Integration | Identifier | What was removed |
|---|---|---|
| Google Tag Manager | `GTM-5SX2QWKV` | `gtm-head.html` (deleted), the `<noscript>` iframe in `header.html`, and the injection code in `vite.config.js` |
| Meta Pixel | `1508925870993842` | `meta-pixel-head.html` (deleted), the `<noscript>` image in `header.html`, and the injection code |
| Google Apps Script appointment endpoint | `script.google.com/macros/s/AKfycbw…/exec` | The submission code in `src/scripts/components/appointment-modal.js` |

**Hospital Meta Pixel (added 12 Dec 2026):** at the marketing team's request, the hospital's own Meta Pixel `1212215524819862` (`PageView`) is on all 32 pages. It is **not** the old vendor pixel.
- **Where:** the script (`meta-pixel-head.html`) goes just before `</head>`. The `<noscript>` image fallback (`meta-pixel-noscript.html`) goes right after `<body>`, because an `<img>` inside `<head>` is invalid HTML and would close `<head>` early.
- **When:** only Vercel Production builds (`VERCEL_ENV=production`) include it, so preview and local visits never reach the marketing data. The switch is in `vite.config.js`.

**What the appointment pop-up does now:** it looks and opens exactly as before. It now submits to the hospital-owned backend described in [§11](#11-appointment-backend). Until that backend is configured on Production, every submission sends nothing and tells the visitor plainly: *"Online appointment requests are temporarily unavailable, and your request has NOT been sent. Please call us on 9550001640…"*

**Why the old form had to go:** the old code showed "Appointment requested successfully!" two seconds after submitting, whether or not anything arrived. Tests confirmed the success message appeared even when the request was blocked.

**Unused scripts checked:** `src/scripts/components/contact-form.js` and `hysteroscopy/hysteroscopy.js` are not loaded by any page and contain no endpoints. `contact-form.js` holds an unused handler that would display a fake success message. Never wire it up as it is.

**Access the hospital still has to deal with (this migration did not touch it):** the GTM container, the Meta Pixel and the Apps Script / Google Sheet behind it are vendor-controlled accounts. The current live site still uses all three until cutover.

## 6. Remaining third-party dependencies

| Dependency | Used for | Notes |
|---|---|---|
| `cdnjs.cloudflare.com` | Font Awesome 6.5.0 icons | Every page |
| `fonts.googleapis.com` / `fonts.gstatic.com` | Poppins and Open Sans fonts | Every page |
| `picsum.photos` | **Random stock photos** used as the main image on 5 Cosmetic Gynecology pages (o-shot, g-shot, clitoral hood reduction, low libido, vaginismus), one `og:image`, and a fallback for any image that fails to load | Content issue; should be replaced with licensed hospital images |
| `placehold.co` | Placeholder shown only if the logo or a hysteroscopy image fails to load | |
| WhatsApp (`wa.me/919550001640`), Facebook, Instagram, Google Maps share link | Outbound links only | Twitter, YouTube and LinkedIn icons link to `#` |

## 7. Nova IVF branding and content ownership

### Removed from deployment output (kept in git)

- `assets/css/`, `assets/js/`: the Nova IVF Drupal theme bundles. They contain about 320 `novaivffertility.com` and CloudFront URLs and are loaded by no page.
- `assets/sites/`: Drupal leftovers.
- `assets/home-page/section-image-buttons.{html,css}`: an unprocessed partial.
- **116 files listed in [`deploy-excluded-assets.txt`](deploy-excluded-assets.txt)**, from the Nova IVF site's dated upload folders. Each was confirmed unreferenced by an automated usage inventory and then reviewed visually. They include:
  - about 40 photographs of **doctors from other hospitals**;
  - Nova IVF-branded blog banners in English and Hindi;
  - the Nova IVF / AH Enterprises logo and Nova's "1 Lakh IVF pregnancies" adverts;
  - Nova icons and stock photography.
  
  Three of these files are referenced only inside a commented-out homepage section.

Kimaya's own unused artwork (`assets/banners/*`, plus `assets/*.png` cosmetic-gynecology illustrations) is intentionally kept.

### Still in use: needs hospital authorization, even for a protected preview

| Asset or content | Where it appears | Problem |
|---|---|---|
| `assets/2024-07/80K-Logo.webp` | Social-share image (`og:image`) on 12 pages: home, doctors, all 10 laparoscopy pages | **Nova IVF logo and trademark**: "NOVA IVF — Celebrating 80000 IVF pregnancies" |
| Five images in `assets/2026-05/` and `assets/2026-06/` | Main image on the 5 fertility pages | **Nova IVF blog banners** (Nova logo and "Read Blog" button). The files also embed a Nova IVF designer's local file paths and username in their metadata. |
| `assets/2025-12/Bannerse_nova.webp` | Main image on all 5 hysteroscopy pages | Uses Nova IVF's **"Self-cycle™ IVF"** trademark |
| "Why Choose Kimaya IVF?" section | Homepage | **Nova IVF claims:** "India's Most Trusted Fertility Brand… 80+ centres", "550+ Expert Fertility Specialists", "80K+ Babies Born" badge, "Rs. 999/- fertility test package" |
| `advance-ivf-solution.webp`, `fertility-services.webp` | Homepage | Taken from the Nova site; licence unknown |
| `doctor-content/2.png`, `3.png`, the banner SVGs | Doctors page, homepage | Doctor photographs: consent and ownership need confirming. `2.png` is 11 MB. |
| 17 homepage and section images | Homepage | Image metadata names the vendor ("Fron X Tools") and the vendor's Canva account and brand IDs; ownership of the Canva designs needs confirming |
| Footer credit "Made by NarrativeX" | Every page | Vendor credit; the hospital should decide whether to keep it |

None of this content was changed. Replacing branding, medical content or claims requires hospital approval.

## 8. Medical statistics requiring hospital approval

| Item | Current value (= production) | Source |
|---|---|---|
| Homepage stat 1 | 11+ Years of Experience in Industry | Copied from the live site; not in any commit |
| Homepage stat 2 | 35K+ Happy Patients | Same |
| Homepage stat 3 | 6+ Expert Doctors & Specialists | Same |
| Homepage stat 4 | **82%+ IVF Success Rate** | Same; this is a clinical outcome claim and needs evidence |
| "Why Choose" section | 80K+ babies, 80+ centres, 550+ specialists, ₹999 package | Nova IVF figures (§7) |
| Banner text | "India's Highest Volume Laparoscopic Surgeon", "Busiest Self cycle IVF Expert" | Kimaya banner artwork; claims need substantiating |

## 9. Broken links and missing legal pages (all already on production)

- **No Privacy Policy and no Terms page exist.** The footer links "Privacy Policy" and "Terms of Use" point to `#`. A hospital that collects patient enquiries needs a real privacy policy before online booking is switched back on.
- `/about-us/` returns 404, yet it is listed in `sitemap.xml` and linked from the homepage "Learn More About Us" button.
- `/laparoscopy-surgeries/` returns 404 and is linked from all 10 laparoscopy pages.
- The Twitter, YouTube and LinkedIn footer icons, and the Laparoscopy, Hysteroscopy and Cosmetic Gynecology menu headings, link to `#`.
- On 4 Cosmetic Gynecology pages, `og:image` points to images that don't exist.

## 10. SEO and structured data corrections pending

All existing titles, descriptions, canonical URLs, OG tags, JSON-LD, `sitemap.xml`, `robots.txt` and the Search Console verification file are preserved: 178 of 178 SEO tags are identical to production in an indexed build. Campaign parameters (`utm_*`, `gclid`, `fbclid`) work on all 32 pages and survive redirects.

Corrections needed, each with hospital approval:

1. **The structured data (JSON-LD) on `/` and `/doctors/` contains literal placeholders:** `REPLACE_WITH_GMB_STREET_ADDRESS`, `REPLACE_PINCODE`, `REPLACE_LAT` and `REPLACE_LNG`, plus `REPLACE_HH:MM` for opening hours and `REPLACE_OR_DELETE` for price range. Fill them in from the Google Business Profile or remove them. **These are live on production now.**
2. Remove `/about-us/` from `sitemap.xml`, or create the page.
3. Replace the Nova `og:image` on 12 pages, make every `og:image` an absolute `https://` URL, and add `og:url` to every page. Add `og:title` and `og:image` to the 10 fertility and hysteroscopy pages.
4. The homepage has no `<h1>`. The Cosmetic Gynecology pages render theirs with JavaScript.

## 11. Appointment backend

**Implemented; not yet configured.** Setup steps are in [`apps-script/README.md`](apps-script/README.md).

```
#apptForm (all 32 pages) ──JSON POST──► /api/appointment (Vercel) ──HMAC-signed──► Apps Script ──► "Kimaya Hospital - Appointment Enquiries" › Enquiries
```

| Part | File |
|---|---|
| Popup form (unchanged HTML; submit logic only) | `src/scripts/components/appointment-modal.js` |
| Validation shared by browser and server | `src/scripts/shared/appointment-validation.js` |
| Vercel function | `api/appointment.js` → `server/appointment-api.js` |
| Google Apps Script | `apps-script/Code.gs` |
| Tests (simulated Google services; never contact Google) | `tests/*.test.js`, run with `npm test` |

**What the visitor sees:**
- Success appears **only after** the row has been written and read back in the sheet. It says the **request** was received, with a `KIM-` reference, and that it is **not a confirmed appointment**.
- On any failure the entered details stay in the form, and nothing claims success.

**What is checked:**
- Both doctors are on an allowlist.
- Names may contain letters of any script.
- Indian mobile and landline numbers and international numbers are normalised to E.164.
- Dates must fall between today (IST) and 12 months ahead.
- The source page must be one of the 32 pathnames; anything else is stored as `unknown`.
- Patient data travels only in the POST body.

**Protections:**
- HMAC-signed requests and responses;
- replay protection;
- idempotency, so a double click or retry still gives one row;
- duplicate marking for the same phone within 30 days;
- rate limits, a honeypot and a minimum fill time;
- LockService;
- every cell written as text, which prevents formula injection;
- exact spreadsheet and header checks;
- timeouts;
- logs with result codes only.

**Production only:** nothing is written unless all four hold:
- `APPOINTMENT_API_MODE=PRODUCTION` in Vercel;
- `API_MODE=PRODUCTION` in Apps Script;
- the deployment is a Vercel **Production** deployment;
- the request comes from `kimayahospitals.com`, `www.kimayahospitals.com` or the project's production domain.

There is no test tab.

**Still pending:** analytics, tag manager, and ads or Meta conversion tracking on hospital accounts, with consent handling as required. These are handled separately by the marketing team.

## 12. Blockers

### Preview: none
Ready for a protected preview **once Deployment Protection is on (§3)**. A protected preview still shows Nova-branded and unverified content (§7, §8) to authenticated reviewers. Leave protection on until that content is authorized or replaced.

### Production cutover: all open
1. Hospital approval of the homepage statistics and banner claims (§8).
2. Remove or authorize the Nova IVF assets and claims still in use (§7).
3. Real Privacy Policy and Terms pages (§9).
4. Appointment backend (§11): create the hospital-owned sheet and Apps Script, set the Production variables, and get hospital approval of the privacy notice and data handling. **A privacy notice must be in place before online booking collects patient names and phone numbers.** Until then, online booking shows the "call us" message.
5. Hospital-owned analytics and ads tracking, if conversion tracking must continue at cutover (§11).
6. Fix the structured-data placeholders and the `/about-us/` sitemap entry (§10).
7. Fix the broken links (§9).
8. At cutover only: set `KIMAYA_ALLOW_INDEXING=true` on Production, deploy, verify robots.txt and the meta robots tag, then switch the domain (§3).
9. Retire the vendor's GTM, Meta Pixel and Apps Script access after cutover (§5).

## 13. Verification performed

Last run 30 Nov 2026 on Node 22.23.5 with Vite 7.3.8:

- **Build:** 32 pages built; 128 output files (98 MB).
- **Routes:** every page returns 200 with and without the trailing slash and with campaign parameters. Unknown URLs return 404. The uppercase redirects return 308 and keep query strings.
- **Visual regression:** Chrome at desktop 1440, tablet 820 and mobile 390, comparing the production-equivalent Vite 4 build (which matched live) with the final Vite 7 build. Fixed-position header and call bar are hidden for capture. **All 96 page/viewport combinations are pixel-identical.**
- **Console and network:** the final build has 0 console errors, 0 page errors, 0 failed requests, 0 HTTP 4xx/5xx responses and 0 requests to tracking or form endpoints, across all 96 page loads. External hosts contacted: cdnjs, Google Fonts, picsum.photos.
- **SEO parity:** in a build with `KIMAYA_ALLOW_INDEXING=true`, all 178 SEO tags (title, description, canonical, robots, OG, JSON-LD) are identical to production, and so are `sitemap.xml`, `robots.txt` and the verification file. A default build differs only by `noindex, nofollow` on all 32 pages and `Disallow: /`.
- **Functional tests:** 276 of 276 checks pass across 6 representative pages on desktop and mobile. They cover the appointment pop-up, validation, the truthful no-submit message, zero requests to tracking or form endpoints, the mobile menu and sub-menus, the sticky call button, and the phone and WhatsApp links.
- **Build checks:** with `KIMAYA_ENABLE_LEGACY_INTEGRATIONS=true` set, a build still contains no legacy identifiers.

**Appointment backend** (3 Dec 2026, Node 22.23.5):
- **`npm test`:** 28 of 28 pass. They run the real `Code.gs` against simulated Google services.
- **Browser end-to-end:** 33 of 33 pass against the local build with the real handler and simulated Apps Script, all 4 appointment buttons on all 32 pages.
- **Visual regression:** new build vs `a443647`, 32 pages × desktop/tablet/mobile.
- **Security:** `npm audit` 0 vulnerabilities; Gitleaks 0 findings (history, working tree, build output); no server code, secrets or Apps Script URL in the browser bundle.
