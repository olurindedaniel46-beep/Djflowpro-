/**
 * DJ Flow Pro secure chat API bootstrap.
 * Deploy as a NEW Cloudflare Worker. Do not replace the existing Flow AI Worker.
 * This first version supports authenticated profile setup and public DJ lookup.
 * Friend/chat operations are deliberately not exposed until their authorization
 * rules and client migration are implemented and tested.
 */
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store" }
});
const b64url = (value) => btoa(String.fromCharCode(...new TextEncoder().encode(value)))
  .replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

async function firebaseUser(request, env) {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer (.+)$/i);
  if (!match) throw new Error("Sign in is required.");
  const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
    encodeURIComponent(env.FIREBASE_WEB_API_KEY), {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken: match[1] })
    });
  const data = await response.json().catch(() => ({}));
  const user = data.users && data.users[0];
  if (!response.ok || !user || user.localId === "") {
    throw new Error("Your sign-in token is invalid or expired. Sign in again.");
  }
  return { uid: user.localId, email: user.email || "" };
}

async function serviceAccessToken(env) {
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (sa.project_id !== env.FIREBASE_PROJECT_ID || !sa.client_email || !sa.private_key) {
    throw new Error("Firebase service-account configuration does not match the project.");
  }
  const now = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({
    iss: sa.client_email, sub: sa.client_email,
    aud: "https://oauth2.googleapis.com/token",
    iat: now, exp: now + 3600,
    scope: "https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email"
  }));
  const unsigned = head + "." + body;
  const pem = sa.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", binary,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(unsigned));
  const jwt = unsigned + "." + btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt })
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) throw new Error("Could not authenticate the chat server with Firebase.");
  return tokenData.access_token;
}

async function db(env, token, path, method = "GET", value) {
  const cleanPath = path ? "/" + path + ".json" : "/.json";
  const url = env.FIREBASE_DATABASE_URL.replace(/\/$/, "") + cleanPath;
  const response = await fetch(url, {
    method, headers: { authorization: "Bearer " + token,
      ...(value === undefined ? {} : { "content-type": "application/json" }) },
    ...(value === undefined ? {} : { body: JSON.stringify(value) })
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error("Firebase database operation failed (" + response.status + ").");
  return data;
}

function validUsername(value) {
  return typeof value === "string" && /^[a-z0-9_]{3,20}$/.test(value);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin") || "";
    const allowed = (env.ALLOWED_ORIGIN || "").split(",").map(x => x.trim()).filter(Boolean);
    const corsOrigin = allowed.includes(origin) ? origin : "";
    const headers = {
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "authorization, content-type",
      "vary": "Origin"
    };
    if (corsOrigin) headers["access-control-allow-origin"] = corsOrigin;
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const respond = async (data, status = 200) => {
      const r = json(data, status);
      const h = new Headers(r.headers);
      Object.entries(headers).forEach(([k,v]) => h.set(k,v));
      return new Response(r.body, { status, headers: h });
    };
    if (origin && !corsOrigin) return respond({ error: "Origin not allowed." }, 403);
    try {
      if (new URL(request.url).pathname === "/health" && request.method === "GET")
        return respond({ ok: true, service: "DJ Flow Pro Chat API", stage: "profile-bootstrap-only" });
      const user = await firebaseUser(request, env);
      const adminToken = await serviceAccessToken(env);
      const path = new URL(request.url);
      if (path.pathname === "/v1/profile" && request.method === "GET") {
        const profile = await db(env, adminToken, "profiles/" + user.uid);
        return respond({ profile: profile || null });
      }
      if (path.pathname === "/v1/profile" && request.method === "POST") {
        const body = await request.json();
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
        const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 30) : "";
        if (!name || name.length > 40 || !validUsername(username))
          return respond({ error: "Enter a name (max 40 characters) and a valid username." }, 400);
        const existing = await db(env, adminToken, "profiles/" + user.uid);
        if (existing) return respond({ error: "This account already has a profile." }, 409);
        const claimUrl = env.FIREBASE_DATABASE_URL.replace(/\/$/, "") +
          "/usernames/" + username + ".json";
        const check = await fetch(claimUrl, { headers: { authorization: "Bearer " + adminToken,
          "X-Firebase-ETag": "true" } });
        const current = await check.json().catch(() => null);
        const etag = check.headers.get("etag");
        if (!check.ok) throw new Error("Could not check username availability.");
        if (current) return respond({ error: "That username is already taken." }, 409);
        const claim = await fetch(claimUrl, { method: "PUT",
          headers: { authorization: "Bearer " + adminToken, "if-match": etag || "null_etag",
            "content-type": "application/json" }, body: JSON.stringify(user.uid) });
        if (claim.status === 412) return respond({ error: "That username was just taken. Choose another." }, 409);
        if (!claim.ok) throw new Error("Could not reserve that username.");
        await db(env, adminToken, "", "PATCH", {
          ["profiles/" + user.uid]: { name, username },
          ["private/" + user.uid]: { email: user.email, phone, phoneVerified: false }
        });
        return respond({ ok: true, profile: { name, username } }, 201);
      }
      if (path.pathname === "/v1/djs" && request.method === "GET") {
        const username = (path.searchParams.get("username") || "").replace(/^@/, "").toLowerCase();
        if (!validUsername(username)) return respond({ error: "Enter a valid username." }, 400);
        const uid = await db(env, adminToken, "usernames/" + username);
        if (!uid) return respond({ dj: null });
        const profile = await db(env, adminToken, "profiles/" + uid);
        return respond({ dj: profile ? { uid, name: profile.name, username: profile.username } : null });
      }
      return respond({ error: "This chat operation is not enabled on the secure server yet." }, 404);
    } catch (error) {
      return respond({ error: error && error.message ? error.message : "Request failed." }, 401);
    }
  }
};
