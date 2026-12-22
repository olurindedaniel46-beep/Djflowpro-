# DJ Flow Pro Chat API — first secure deployment

This is a separate Cloudflare Worker. **Do not replace the existing Flow AI Worker.**
This first stage provides authenticated profile retrieval/creation and one-DJ username lookup only. It intentionally does not enable friend requests, DMs, groups, or messages yet; the browser client still needs to be migrated before those features can safely work.

## Required values (never commit these)
- `FIREBASE_PROJECT_ID`: Firebase project ID (the same project used by the web app).
- `FIREBASE_WEB_API_KEY`: Firebase web app API key (this is a client identifier, not an admin secret).
- `FIREBASE_DATABASE_URL`: exact Realtime Database URL.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: complete service-account JSON, stored only as a Cloudflare secret.
- `ALLOWED_ORIGIN`: `https://olurindedaniel46-beep.github.io`

Create a service account in Google Cloud / Firebase with only the permissions needed to administer this Realtime Database. Do not share its JSON private key in chat, commit it to GitHub, or put it in browser code. If the project uses a different domain/origin, set the exact app origin.

## Deploy
1. In Cloudflare, create a **new Worker** named `djflowpro-chat-api`. Leave the existing `lingering-paper-...` Flow AI Worker untouched.
2. Paste `worker.js` into the new Worker editor and deploy.
3. In Worker Settings → Variables and Secrets, add the three plain-text variables `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, `FIREBASE_DATABASE_URL`, and `ALLOWED_ORIGIN`.
4. Add `FIREBASE_SERVICE_ACCOUNT_JSON` as a **Secret**, paste the full service-account JSON into Cloudflare's secret field, and save. Never send it to anyone.
5. Open the new Worker URL plus `/health`. It should return `{"ok":true,...}`.

## Database rules
The supplied `firebase.database.rules.json` keeps all direct client access denied. Keep these rules in place while the client migration is unfinished. Do not change them to public read/write or broad authenticated access.

## Current limitation
The current `onlinechat.js` still reads/writes Firebase directly. Therefore this Worker deployment alone will **not** make the existing chat screen work. The next stage must migrate every profile/friend/group/message operation to specific server routes and then test with two separate accounts before changing any production branch. Do not merge or publish the chat upgrade until that is complete.
