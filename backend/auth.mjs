// Google sign-in served by the site's own Worker. The header's AccountArea
// reads /api/auth/config and /api/auth/me; sign-in runs
// /api/auth/google/start?returnTo=… → Google → /api/auth/google/callback.
// Tables: users, sessions, oauth_states (migrations/0003). With
// GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET unset, config answers
// sign_in_ready: false and the header shows its coming-soon state — the
// routes turn the feature on by themselves once the owner adds the keys.
import { json, cookieValue, hexId, newVisitor } from "./util.mjs";

const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const SESSION_DAYS = 30;

const ready = (env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/** A browser navigation (Accept wants html); a fetch/XHR marks sec-fetch-dest: empty. */
function wantsBrowser(request) {
  const accept = request.headers.get("accept") || "";
  const dest = request.headers.get("sec-fetch-dest") || "";
  return dest !== "empty" && (accept.includes("text/html") || !accept.includes("application/json"));
}

function safeReturnTo(raw) {
  const value = String(raw || "/");
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export async function handleAuthConfig(_request, env) {
  return json({ provider: "google", sign_in_ready: ready(env) });
}

export async function handleAuthStart(request, env, url) {
  if (!ready(env)) {
    if (!wantsBrowser(request)) return json({ error: "sign_in_not_configured" }, 409);
    return Response.redirect(new URL("/", url.origin).toString(), 302);
  }
  const state = hexId(16);
  const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
  await env.DB.prepare("INSERT INTO oauth_states (state, return_to, created_at) VALUES (?1, ?2, ?3)")
    .bind(state, returnTo, Date.now())
    .run();
  const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", new URL("/api/auth/google/callback", url.origin).toString());
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", "openid email profile");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("prompt", "select_account");
  return Response.redirect(authorize.toString(), 302);
}

/** The signed-in row (session + user), or null; expired sessions are removed. */
export async function readSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const row = await env.DB.prepare(
    "SELECT s.expires_at AS expires_at, u.id AS user_id, u.email AS email, u.name AS name, u.picture AS picture, u.tier AS tier " +
      "FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?1"
  )
    .bind(token)
    .first();
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token = ?1").bind(token).run();
    return null;
  }
  return row;
}

export async function handleAuthMe(request, env) {
  const session = await readSession(request, env);
  if (!session) return json({ signedIn: false }, 401);
  return json({
    signedIn: true,
    user: { email: session.email, name: session.name || null, picture: session.picture || null },
    plan: session.tier || "free",
    subscription: (session.tier || "free") !== "free",
  });
}

export async function handleAuthLogout(request, env, url) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (token && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE token = ?1").bind(token).run();
  if (wantsBrowser(request)) {
    const headers = new Headers();
    headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`);
    headers.append("set-cookie", `${HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`);
    headers.append("location", new URL("/", url.origin).toString());
    return new Response(null, { status: 303, headers });
  }
  const response = json({ ok: true });
  response.headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`);
  response.headers.append("set-cookie", `${HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`);
  return response;
}

export async function handleAuthCallback(request, env, url) {
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const browser = wantsBrowser(request);
  const fail = () =>
    browser ? Response.redirect(new URL("/", url.origin).toString(), 302) : json({ error: "sign_in_failed" }, 502);
  if (!ready(env) || !code || !state || !env.DB) return fail();
  const row = await env.DB.prepare("SELECT return_to, created_at FROM oauth_states WHERE state = ?1").bind(state).first();
  if (!row || Date.now() - Number(row.created_at) > 10 * 60 * 1000) return fail();
  await env.DB.prepare("DELETE FROM oauth_states WHERE state = ?1").bind(state).run();
  let idToken = null;
  try {
    const tokenJson = await (
      await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: new URL("/api/auth/google/callback", url.origin).toString(),
          grant_type: "authorization_code",
        }),
      })
    ).json();
    idToken = tokenJson && typeof tokenJson.id_token === "string" ? tokenJson.id_token : null;
  } catch {
    return fail();
  }
  if (!idToken) return fail();
  let claims;
  try {
    claims = JSON.parse(atob(idToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return fail();
  }
  if (!claims || claims.aud !== env.GOOGLE_CLIENT_ID || Number(claims.exp) * 1000 < Date.now()) return fail();
  const sub = String(claims.sub || "");
  const email = String(claims.email || "");
  const name = claims.name ? String(claims.name) : null;
  const picture = claims.picture ? String(claims.picture) : null;
  if (!sub || !email) return fail();
  await env.DB.prepare(
    "INSERT INTO users (id, google_sub, email, name, picture, tier, created_at) VALUES (?1, ?2, ?3, ?4, ?5, 'free', ?6) " +
      "ON CONFLICT (google_sub) DO UPDATE SET email = excluded.email, name = excluded.name, picture = excluded.picture"
  )
    .bind(`u_${hexId(8)}`, sub, email, name, picture, Date.now())
    .run();
  const user = await env.DB.prepare("SELECT id FROM users WHERE google_sub = ?1").bind(sub).first();
  if (!user) return fail();
  const sessionToken = hexId(32);
  const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  await env.DB.prepare("INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(sessionToken, user.id, Date.now(), expires)
    .run();
  const target = new URL(safeReturnTo(row.return_to), url.origin);
  const headers = new Headers();
  headers.set("location", target.toString());
  headers.append("set-cookie", `${SESSION_COOKIE}=${sessionToken}; Path=/; Max-Age=${SESSION_DAYS * 86400}; Secure; HttpOnly; SameSite=Lax`);
  headers.append("set-cookie", `${HINT_COOKIE}=1; Path=/; Max-Age=${SESSION_DAYS * 86400}; SameSite=Lax`);
  headers.append("set-cookie", `aid=${cookieValue(request, "aid") || newVisitor()}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`);
  return new Response(null, { status: 303, headers });
}
