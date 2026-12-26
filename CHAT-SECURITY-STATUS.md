# DJ Flow Pro Online Chat — Security Status

## Current state

- The `app-wide-auth` branch introduces a single DJ Flow Pro sign-in/register gate. Online Chat no longer renders its own sign-in or registration screens and consumes the same Firebase session as the app. Changes are isolated from production `main` pending CI and review.

- The app-wide account changes are isolated on `app-wide-auth`; production `main` and the backup branch have not been changed.
- `onlinechat.js` now routes profile creation, friend requests, acceptance/decline, group creation, message sending, presence updates, and chat reads through the separate Cloudflare Chat API. Direct browser Firebase writes have been disabled.
- `chat-worker/worker.js` now contains authenticated profile, DJ directory, allowlisted data reads, friend, group, message, and presence operations.
- `firebase.database.rules.json` remains deny-all for direct browser reads/writes.
- GitHub Actions performs syntax checks and source-level assertions. A green run is not a security audit or live Firebase integration test.

## Backend controls implemented in source

1. Every non-health API request requires a Firebase ID token verified through Firebase Authentication.
2. Privileged Realtime Database access uses a service-account JSON secret stored only in the Worker environment.
3. Data reads use explicit path allowlists; the Worker does not accept arbitrary database paths from clients.
4. Friend requests and acceptance are performed server-side. The server creates the DM only when the recipient accepts.
5. DM reads and sends check participant membership and confirmed friendship.
6. Group creation validates member IDs and requires accepted friendships with all invited DJs.
7. Message bodies are limited to 1,000 characters; user-facing profile names/usernames are validated.
8. The browser no longer performs direct Firebase database writes. The app uses its shared Firebase account session when calling the Chat Worker.

## Not yet verified — do not release to production

- The new `djflowpro-chat-api` Worker has been deployed to Cloudflare. The user confirmed that `/health` returns the expected `secure-chat-v1` response.
- The user reports adding the Firebase variables and `FIREBASE_SERVICE_ACCOUNT_JSON` secret. Their values and permissions have not been independently inspected.
- The Worker has **not** yet been verified against the live Firebase project with authenticated API requests.
- The app has **not** completed two-account end-to-end tests.
- Username claim concurrency, race conditions, abuse/rate limiting, account deletion, and full privacy review still need testing.
- Do not merge PR #1 or change production `main` until deployment and two-account authorization tests pass.

## Deployment notes

Follow `chat-worker/README.md`. The user has created and deployed a new Worker named `djflowpro-chat-api`; the existing Flow AI Worker was left untouched. The user reports configuring `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, `FIREBASE_DATABASE_URL`, `ALLOWED_ORIGIN`, and the `FIREBASE_SERVICE_ACCOUNT_JSON` secret. Never place the service-account JSON in GitHub, browser code, or ChatGPT.

Keep Firebase Realtime Database rules deny-all for direct browser access. Never solve permission errors by enabling public reads/writes or broad authenticated access.

## Known feature limitations

- Selecting contacts through a supported browser Contact Picker is not phone-number matching. Automatic matching requires a verified phone-number workflow and privacy consent.
- Notifications currently use browser polling. They are not guaranteed after the app/browser is fully closed. Reliable background push needs a push subscription store, service worker handler, and trusted sender.
- Presence is best-effort while the app is active.
- Admin bootstrap and public community chat remain disabled pending trusted identity and moderation controls.
