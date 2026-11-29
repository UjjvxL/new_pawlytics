# Pawlytics

**Pawlytics** is a mobile-first community reporting and risk-awareness platform for dog-related street safety. It brings citizen reports, explainable map signals, safer-walk guidance, nearby animal-care discovery, and protected authority workflows into one application.

## Quick links

- **Landing page:** [pawlytics-84071.web.app](https://pawlytics-84071.web.app/)
- **Live app:** [Citizen map](https://pawlytics-84071.web.app/app)
- **Public authority presentation:** [Command centre](https://pawlytics-84071.web.app/authority)
- **Citizen and map demo:** [NCR demo](https://pawlytics-84071.web.app/demo)
- **Watch companion demo:** [Watch home](https://pawlytics-84071.web.app/demo/watch) · [Interactive watch map](https://pawlytics-84071.web.app/demo/watch/map)
- **Staff sign-in:** [Protected authority workspace](https://pawlytics-84071.web.app/authority/live)
- **Source code:** [GitHub repository](https://github.com/UjjvxL/new_pawlytics)
- **Firebase project:** [Project overview](https://console.firebase.google.com/project/pawlytics-84071/overview)
- **Build, checks, and deployments:** [GitHub Actions](https://github.com/UjjvxL/new_pawlytics/actions)
- **Previous reference deployment:** [pawlytics-506516.web.app](https://pawlytics-506516.web.app/)

> Demo pages use clearly labelled sample data. They do not create public alerts or contact emergency services.

## Demo for judges (about 60 seconds)

One fictional report travels from a resident to an officer and back, in a single browser tab:

1. Open the [NCR demo](https://pawlytics-84071.web.app/demo) and tap **Try sample incident**, then **Submit sample incident**. The receipt shows an ID such as `PAW-DEMO-0042` and the status "Needs officer review".
2. Tap **Open officer view**. The same case appears above the sample queue and as a pin on the officer map, with a labelled, simulated evidence summary.
3. Optional: tap **Request more evidence**, open **Resident view · View receipt**, and tap **Send sample reply**. The officer sees the resident's answer.
4. Choose a sample ward team, tap **Assign team**, then **Record site inspection**. The map shows the team's simulated route and arrival time.
5. Tap **Resident view · View receipt**. The same ID now shows "Site inspected · sanitation follow-up assigned", and it survives a page refresh. **Share case** opens the phone's share sheet; **Reset demo** starts again.
6. Bite help: tap **Safety** on the map (or open [`/demo?bite=1`](https://pawlytics-84071.web.app/demo?bite=1)). It shows first aid, the nearest vaccine centre with stock and Google Maps directions, and a calendar file with a reminder for every vaccine dose.

**Real versus simulated:** the clicks, state changes, storage, sharing and calendar file are real browser behaviour. The incident, evidence summary, people, municipal actions, team arrival times and vaccine stock are fictional. Nothing is uploaded, dispatched or sent to a server. The case lives in this tab's `sessionStorage`, and both screens label it "Simulated case · no dispatch". No sign-in, GPS, camera or microphone permission is needed; if the browser asks for location, either answer works.

## Features

### Landing page

- Product homepage at `/` for city and animal-care teams, with a clear path for residents to the live map.
- A WebGL scale model of a ward (three.js, loaded only after the page is on screen) pinned behind the hero and the "How it works" story. Scrolling moves the camera through the four steps: a report drops, the checks run, a hotspot forms, and a ward team drives out. A progress rail jumps between steps.
- Motion system: smooth scrolling (Lenis), word-by-word headline reveals, scroll-linked transitions, tilting demo cards, and a magnetic custom cursor that leaves paw prints over the map.
- Fallbacks: without hardware-accelerated WebGL (no WebGL, software-only graphics such as SwiftShader, or Data Saver on) the animated 2D map stays. Touch screens get no custom cursor. With "reduce motion" turned on, there's no smooth scrolling, reveal or cursor, and the 3D story steps between states instead of moving.
- Also: the four demos with labelled sample data, how reports are checked, the commitments and limits that build trust, an FAQ, and a "Request a walkthrough" form.
- Pre-rendered to static HTML at build time, so it appears before JavaScript loads and search engines can read it. It never loads Firebase or Google Maps.
- The request form calls the `submitPartnerInquiry` Cloud Function, which validates the fields, rate-limits each network to 5 requests an hour, and stores requests in the private `partnerInquiries` collection (readable only by platform admins with 2-step sign-in).

### Citizen experience

- Sign in with Google using Firebase Authentication.
- Submit a report with a photo, category, severity, observation time, and location.
- Upload from a camera or photo library and dictate a report in English, Hindi, or Marathi where the browser supports speech recognition.
- Track server-confirmed report-processing stages and receive notifications, review outcomes, and downloadable report receipts.
- View nearby reports and explainable 250-metre yellow/red hotspot zones.
- Compare walking routes using active, time-decayed reports; review route-risk explanations and hand off a selected route to Google Maps.
- Find emergency vets, hospitals, vet clinics, rescue NGOs, and rabies-care locations: each button opens a Google Maps search near you (a plain link, so it costs nothing). If Google Maps is unavailable, the app provides an OpenStreetMap view and external search/directions links.
- Read bite first-aid guidance and use location-aware links to find nearby care.
- After a bite: see rabies-vaccine centres with free Google Maps directions (sample stock in the demo), pick the dose schedule on the vaccination card, and download a calendar file with a reminder for every dose. Everything runs in the browser, with no account or paid service.
- View profile, contribution history, incentives, privacy controls, and report-verification status.

### Verification, privacy, and safety

- Server-side image/report checks use Gemini with model fallbacks. The Gemini key stays on the server and is not included in the browser bundle.
- Validate image bytes and supported EXIF/XMP metadata, compare location/time evidence, detect exact-image duplicates, apply trust/rate checks, and route uncertain or high-risk reports for human review.
- AI is a moderation signal, not proof that an image or report is genuine.
- Original report evidence is private by default. Public thumbnails require opt-in and privacy checks; raw evidence locations are not exposed on the public map.
- Firestore and Storage rules enforce ownership and organization boundaries and prevent direct client creation or approval of protected safety records.
- Risk scores and route suggestions are decision support only. Pawlytics does not guarantee a route is safe and does not dispatch emergency services.

### Web app security

- **Response headers** (set in `firebase.json`): every response sends `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that limits camera, microphone, location and fullscreen to the site itself. App pages also send `X-Frame-Options: SAMEORIGIN` and `Content-Security-Policy: frame-ancestors 'self'` against clickjacking. Firebase's reserved `/__/` URLs are left out because Firebase Auth embeds them during sign-in. Firebase Hosting enforces HTTPS with HSTS.
- **Demo case data** (`src/demo-case/`): the stored record holds only an ID, status codes and timestamps. Stored values are size-capped, strictly validated and rebuilt from known fields before use, and every sentence on screen comes from code constants, so an edited record is ignored rather than displayed. Status changes follow an explicit transition table enforced in the model.
- **Failure handling:** if the Maps key, quota or billing fails, the map code stops drawing on Google Maps and the OpenStreetMap fallback stays usable. An app-level error boundary shows a reload screen instead of a blank page.
- **Supply chain:** GitHub Actions are pinned to commit SHAs, and every change runs the full checks before it can deploy.

### Authority tools

- Public presentation dashboard at `/authority` with labelled sample data and real PDF export.
- Protected staff workspace at `/authority/live`, requiring an active organization membership and verified second factor.
- Organization-scoped ward analytics and report review with reasoned decisions and ward assignment.
- Animal Birth Control (ABC) lifecycle records and anti-rabies vaccine (ARV) stock movements, written by server transactions with idempotent retries and audit events.
- Production queues remain empty when there is no live evidence; presentation records are not inserted into real operational data.

## Pages

| Route | Purpose | Access |
| --- | --- | --- |
| `/` | Landing page and walkthrough requests | Public |
| `/app` | Live citizen map and reporting (installed copies open here) | Public map; sign-in required for account actions |
| `/demo` | NCR sample map, reports, care discovery, and route demo | Public; sample data |
| `/demo?report=1` | Local-only sample report draft | Public; does not upload evidence |
| `/demo?report=sample` | Report form with the fictional sample incident loaded | Public; creates a simulated case in this tab only |
| `/demo?receipt=1` | Reopens this tab's simulated case receipt | Public; reads this tab's `sessionStorage` |
| `/demo?bite=1` | Opens bite help: first aid, vaccine centres and dose reminders | Public; sample vaccine stock |
| `/demo?cctv=1` | Opens the CCTV detection concept directly | Public; prerecorded footage |
| `/demo/watch` | Walking and emergency-guidance presentation | Public; simulated actions are labelled |
| `/demo/watch/map` | Interactive map for the watch-sized companion | Public |
| `/authority` | Authority command-centre presentation | Public; sample data |
| `/demo/authority` | Authority workflow demonstration | Public; sample data |
| `/authority/live` | Private staff workspace and operations | Authorized organization members with MFA |
| `/test` | Development report, route, and map tools | Development/testing |

## Technology

- **Frontend:** React 18, TypeScript, Vite, CSS, Google Maps JavaScript API, Places and Routes APIs, with an OpenStreetMap fallback.
- **Backend:** Firebase Authentication, Cloud Firestore, Cloud Storage, Cloud Functions (Node.js 22), Firebase security rules, and Google Gemini/Vertex-compatible verification.
- **Region:** Cloud Functions, Firestore, and Storage are configured for `asia-south1` (Mumbai).
- **Hosting:** Firebase Hosting project `pawlytics-84071`.
- **Tests:** ESLint, Functions unit tests, Firestore/Storage rules tests, callable integration tests against isolated emulators, unit tests for the demo-case model, and Playwright desktop/phone browser tests.

## Local development

### Requirements

- Node.js 22
- Java 21 or newer for Firebase emulator tests
- A Firebase/Google Cloud project for live authentication, maps, uploads, and backend functions

### Configure credentials

Use one Firebase/Google Cloud project for the Firebase services, Maps APIs, and Gemini configuration.

1. Create a Firebase project, add a Web app, enable Google sign-in, and create the default Firestore database and Storage bucket.
2. Use the **Blaze** plan for deployed Cloud Functions and Cloud Storage. Attach a billing account and review the relevant Firebase and Google Maps pricing/quotas before enabling live use.
3. Enable these APIs in the same Google Cloud project: **Maps JavaScript API**, **Geocoding API**, and **Routes API**. Optionally enable **Places API (New)** for typed destination suggestions; it is billed per request, so set a daily quota first. The care directory does not use it.
4. Create a Google Maps browser key. Restrict it to the app's website origins and only the APIs above. For local Vite development, allow `http://localhost:5173/*` and `http://127.0.0.1:5173/*`; add the production host `https://pawlytics-84071.web.app/*`.
5. Copy the local setup template and fill in the Firebase web configuration, restricted Maps key, and server-only Gemini key:

```powershell
Copy-Item .setup.example.mjs .setup.local.mjs
```

On macOS/Linux, use `cp .setup.example.mjs .setup.local.mjs`.

Edit `.setup.local.mjs` and paste the complete Firebase `firebaseConfig` object and the two keys. Then run:

```bash
npm run setup:local
```

The helper writes `.env.local`, `functions/.secret.local` for local emulators, and selects `pawlytics-84071` as the Firebase CLI project. It does not create cloud resources or deploy. The template and generated credential files are ignored by Git. Never commit them.

Firebase's web config and a Maps browser key are visible in a browser by design; protect them with Firebase security rules, website restrictions, and API restrictions. **Never put the Gemini key in a `VITE_*` variable.** A local `functions/.secret.local` file does not configure deployed functions.

### Install and run

```bash
npm install
npm --prefix functions install
npm run dev
```

Open the local URL shown by Vite (normally `http://localhost:5173`). For LAN testing:

```bash
npm run dev -- --host 0.0.0.0
```

Browsers only grant GPS and camera access in secure contexts such as HTTPS or localhost. Plain HTTP on a LAN may not provide those permissions.

The landing page is at `/` and the live map at `/app`. Optionally set `VITE_CONTACT_EMAIL` in `.env.local` to show a public inbox in the landing page footer and offer it when the request form can't reach the server.

`npm run build` runs `scripts/prerender-landing.mjs` after Vite: it renders the landing page into `dist/index.html` and saves the plain app shell as `dist/app.html`, which `firebase.json` serves for every other route. Hashed files under `/assets/` are cached for a year; HTML is never cached.

### Configure Gemini for deployed functions

Store the Gemini key in Firebase Secret Manager for the selected project. From an authenticated Firebase CLI session, run:

```bash
npx firebase login
npx firebase functions:secrets:set GEMINI_API_KEY
```

The CLI securely prompts for the value. Enable the required API/model access and check quota in the project that owns the key. Model fallbacks improve resilience but do not guarantee quota or availability. See [Firebase secret parameters](https://firebase.google.com/docs/functions/config-env#secret_parameters).

### Run checks

```bash
npm run lint
npm run typecheck
npm run build
npm test
```

`npm test` includes lint, Functions unit tests, Firestore/Storage rules tests, callable integration tests, and Playwright browser tests. Emulator tests use the isolated `demo-pawlytics` project; they do not send SMS or use production data. Phone-sized browser tests emulate Chrome viewports and are not physical-device or Safari certification. Speech tests stub the browser API; actual microphone recognition depends on browser and operating-system support. Browser tests block the paid Google Places API at the network level, so a test run never spends money; the one live destination-search check runs only with `LIVE_GOOGLE_APIS=1`. On CI, Playwright retries a failed test once so a single flaky live-data check (Google Places or Maps) cannot block a deploy; local runs never retry.

Optional live smoke tests create isolated test reports and remove their documents and images. Use only a designated test account and review the scripts before running:

```bash
LIVE_SMOKE=1 LIVE_SMOKE_UID=your_test_account_uid npm run test:live
npm run test:e2e:live
```

## Deployment

Pull requests run the automated validation workflow. A push or merge to `main` runs the checks and, on success, deploys the app and Firebase backend to project `pawlytics-84071`:

```bash
npm run build
npm --prefix functions run build
npx firebase deploy --project pawlytics-84071 --only firestore:rules,firestore:indexes,storage,functions,hosting
```

The GitHub Actions workflow uses Google Cloud Workload Identity Federation (OIDC); it does not require a service-account private key in GitHub. Deployment uses repository variables for public browser configuration and the OIDC provider/service-account identifiers. The Gemini secret stays in Google Secret Manager. See [the deployment workflow](.github/workflows/deploy.yml) and [workflow runs](https://github.com/UjjvxL/new_pawlytics/actions).

## Operational limits and launch checklist

- Walkthrough requests land in the `partnerInquiries` Firestore collection; nothing emails the team yet. Enable a Firestore TTL policy on `inquiryRateLimits.expiresAt` so expired rate-limit counters are deleted.
- Reports and public map signals depend on available, verified contributions. Early wards may have sparse data; absence of a hotspot is not evidence of safety.
- Google Maps, Routes, Gemini and Firebase quotas and billing apply. Configure API restrictions, budgets/alerts, and daily quota limits in Google Cloud so usage stays inside the free tiers. Places API (New) is optional and billed per request; keep it disabled or capped.
- Before a broad public launch, configure and enforce Firebase App Check, monitor abuse and spend, maintain backups, and complete privacy/legal review.
- Route guidance is not a safety guarantee. AI output is not a medical diagnosis or proof of report authenticity.
- The prototype does not connect to emergency dispatch/112, hospital/FHIR systems, or official municipal feeds. Watch sightings and CCTV examples are simulations and are labelled as such.
- Actual camera/GPS/microphone behavior varies by device and browser. Real SMS-based MFA requires a staff member to enroll and verify their own phone.

For animal-care operations, ABC records document workflow stages; they do not perform veterinary treatment. ARV stock ledgers record reported movements and are not connected to a hospital or vaccine inventory system.

## Deployment history

- Feature parity, map fallback, watch companion, and protected authority MFA: [PR #1](https://github.com/UjjvxL/new_pawlytics/pull/1)
- Public authority presentation, protected operations tracking, PDF export, and safety improvements: [PR #2](https://github.com/UjjvxL/new_pawlytics/pull/2)
- Landing page, resident-to-officer demo case, its hardening, hosting security headers and Maps-failure safety: [commits on `main`](https://github.com/UjjvxL/new_pawlytics/commits/main)
- Current production deployment: [pawlytics-84071.web.app](https://pawlytics-84071.web.app/)
