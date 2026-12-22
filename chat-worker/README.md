# DJ Flow Pro Chat API — secure backend

This is a **new, separate Cloudflare Worker**. Do not replace or edit the existing Flow AI Worker.

The Worker verifies Firebase ID tokens and performs privileged Realtime Database access with a server-side service-account secret. The browser chat client is being migrated to call this API; direct browser database writes are disabled in `onlinechat.js`.

## Implemented API operations

- `GET /health` — deployment health check (no account data).
- `GET /v1/profile` and `POST /v1/profile` — read/create the signed-in user's profile; username reservation uses an ETag conditional write.
- `GET /v1/djs?username=...` and `GET /v1/directory` — public display-only DJ discovery.
- `GET /v1/data?path=...` — explicit allowlist of own friends/requests/chat list/presence, public display profiles, and chat messages/meta only when the caller is a chat member. This is not an arbitrary database proxy.
- `POST /v1/action` — narrow actions: `friend.request`, `friend.accept`, `friend.decline`, `group.create`, `message.send`, and `presence.update`.

Friend acceptance is required before a DM is created or can be used. Group invitations are limited to already accepted friends. Message send/read checks chat membership on the server. Admin chat, public community chat, and background push are not implemented.

## Cloudflare configuration

Create a **new Worker** named `djflowpro-chat-api`; leave the existing `lingering-paper-...-djflowpro-ai` Flow AI Worker untouched.

Set these plain-text variables in Worker Settings → Variables and Secrets:

- `FIREBASE_PROJECT_ID`: Firebase project ID used by the app.
- `FIREBASE_WEB_API_KEY`: Firebase web app API key.
- `FIREBASE_DATABASE_URL`: exact Realtime Database URL.
- `ALLOWED_ORIGIN`: `https://olurindedaniel46-beep.github.io` (add another exact origin only if the app is served there too).

Add `FIREBASE_SERVICE_ACCOUNT_JSON` as a **Secret**, not a plain-text variable. Its value is the full service-account JSON. Never send this JSON to ChatGPT, commit it to GitHub, or place it in browser code. Use a dedicated service account with only the minimum Realtime Database permissions needed; avoid reusing a broad personal account credential.

## Deploy steps

1. In Cloudflare, create a new Worker called `djflowpro-chat-api`.
2. Paste the complete contents of `worker.js` into its editor and deploy.
3. Add the four variables above and the `FIREBASE_SERVICE_ACCOUNT_JSON` secret.
4. Visit the new Worker URL followed by `/health`. It should return a small JSON health response.
5. In DJ Flow Pro → Online DJ Chat → Server settings, enter the Firebase API key, database URL, and this new Chat Worker URL. Save, then sign in again.

## Firebase rules

Keep `firebase.database.rules.json` deny-all for browser access. The trusted Worker uses its server-side OAuth credential to perform the permitted database operations. Do not make the database public or enable broad authenticated writes.

## Verification and limitations

GitHub Actions checks syntax and source-level assertions. They are **not** proof of live authorization. Before merging or switching production, test with two separate accounts: non-members cannot read/send messages, a DM cannot be used before friendship, only accepted friends can be added to groups, and one user's private data cannot be read by another. The Worker has not yet been deployed or tested against the live Firebase project.

Presence and notification polling are best-effort while the app/browser is running. True background push, admin bootstrap, moderation, and public community chat are not included.