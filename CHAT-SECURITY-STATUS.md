# DJ Flow Pro Online Chat — Security Status

## Current state

- The chat upgrade is isolated on `chat-social-upgrade`; production `main` is unchanged.
- `onlinechat.js` contains DJ discovery, friend-request UI, friends list, direct-chat flow, group-chat flow, presence polling, and browser-notification polling.
- GitHub Actions checks JavaScript syntax and source-level smoke assertions. A green run is not a security review or a live Firebase integration test.

## Do not deploy this chat upgrade yet

The current browser client performs multi-user writes through Firebase Realtime Database REST:

- Sending a request writes under both `friendRequests/{recipientUid}` and `sentRequests/{senderUid}`.
- Accepting a request writes both users' `friends` records and removes request records for both users.
- Creating a direct chat writes chat metadata and `userChats` entries for both participants.
- Creating a group writes group metadata and `userChats` entries for every member.

The Firebase rules inspected during setup deny all reads and writes. Do not solve this by enabling public access or broad authenticated writes. That would expose private chat data and permit account impersonation or unauthorized writes.

## Required secure implementation

1. Add a trusted server endpoint (Cloudflare Worker or equivalent) that verifies the Firebase ID token on every request.
2. Keep privileged Firebase service-account credentials only in server-side secrets. Never put them in `index.html`, `onlinechat.js`, GitHub, or a message to the assistant.
3. Expose narrowly scoped operations only: send request, accept/decline request, create direct chat after confirmed friendship, create group with validated members, and send/read messages only for verified participants.
4. Validate all user IDs, membership, payload sizes, message lengths, and operation ownership server-side. Do not expose a generic arbitrary-path Firebase proxy.
5. Keep Firebase client rules restrictive. Public profile/username lookup must expose only public display fields; `private/{uid}` must remain readable only by its owner or trusted backend.
6. Update the browser client to call those operations rather than writing across users directly.
7. Test with two separate test accounts: unauthorized reads/writes denied, friend request acceptance required before DM, non-member group access denied, and message access limited to participants.

## Secure backend groundwork added (not yet connected)

- `chat-worker/worker.js` is a separate Cloudflare Worker starter. It verifies Firebase sign-in tokens through Firebase Authentication, uses a server-side service-account secret for database access, and currently exposes only authenticated profile GET/POST and limited username lookup.
- `firebase.database.rules.json` preserves deny-by-default client access.
- `chat-worker/README.md` contains the deployment checklist and required Cloudflare settings.
- The Worker does **not** yet implement friend requests, DMs, groups, messages, admin bootstrap, or push notifications. The current `onlinechat.js` has not yet been migrated to call it. Deploying this first stage alone will not unlock the existing chat UI.
- Never put the service-account JSON in GitHub or send it in ChatGPT. Store it only as a Cloudflare Worker Secret.

## Known feature limitations

- Selecting contacts through a supported browser Contact Picker is not phone-number matching. Automatic matching requires a verified phone-number workflow and privacy consent.
- Notifications currently use browser polling. They are not guaranteed after the app/browser is fully closed. Reliable background push requires push subscription storage, a service worker push handler, and a trusted sender endpoint.
- Presence is best-effort while the app is active.

## Release gate

Do not merge PR #1 or deploy this branch until the trusted backend, restrictive database rules, and two-account authorization tests are implemented and verified. Keep the backup branch intact.
