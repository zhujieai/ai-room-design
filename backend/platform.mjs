// The site's own platform endpoints: the contact-form inbox the owner's
// Studio reads (shipsite_contact_messages), the page-event log
// (shipsite_events; purchase-shaped names are refused from the browser —
// only the Worker's own payment code writes those with evs_ ids), and the
// auth capability probe.
import { json, currentVisitor, msgId, evtId, readBody } from "./util.mjs";
import { rateHit } from "./store.mjs";

const REFUSED_EVENTS = ["checkout_started", "checkout_completed", "purchase", "refund"];
const EVENT_NAME = /^[a-z][a-z0-9_]{1,39}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function handleContact(request, env) {
  if (!env.DB) return json({ error: "storage_not_connected" }, 503);
  const body = await readBody(request);
  if (!body) return json({ error: "invalid", detail: "email and message are required" }, 400);
  const email = String(body.email || "").trim();
  const message = String(body.message || "").trim();
  const name = String(body.name || "").trim().slice(0, 200);
  if (!EMAIL.test(email) || message.length < 2) {
    return json({ error: "invalid", detail: "email and message are required" }, 400);
  }
  if (message.length > 10000) return json({ error: "invalid", detail: "message too long" }, 400);
  const who = currentVisitor(request) || "ip:" + (request.headers.get("cf-connecting-ip") || "unknown");
  const gate = await rateHit(env.DB, `contact:${who}`, 5, 3600);
  if (!gate.allowed) return json({ error: "rate_limited", retry_after: gate.retryAfter }, 429);
  const id = msgId();
  const path = String(body.path || new URL(request.url).pathname).slice(0, 512);
  await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(id, path, JSON.stringify({ name, email, message }), new Date().toISOString())
    .run();
  return json({ ok: true, id });
}

export async function handleEvents(request, env) {
  if (!env.DB) return json({ error: "storage_not_connected" }, 503);
  const body = await readBody(request);
  if (!body) return json({ error: "invalid" }, 400);
  const name = String(body.name || "");
  if (!EVENT_NAME.test(name)) return json({ error: "invalid" }, 400);
  if (REFUSED_EVENTS.includes(name)) return json({ error: "refused" }, 400);
  const sid = typeof body.sid === "string" && body.sid ? body.sid.slice(0, 128) : null;
  const props = body.props && typeof body.props === "object" ? JSON.stringify(body.props).slice(0, 8192) : null;
  const path = String(body.path || "").slice(0, 512);
  await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(evtId(), name, path, props, new Date().toISOString(), sid)
    .run();
  return json({ ok: true });
}

export function handleAuthConfig(env) {
  const ready = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  return json({ sign_in_ready: ready, providers: ready ? ["google"] : [] });
}
