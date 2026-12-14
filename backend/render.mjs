// The room-redesign pipeline: POST /api/render meters the anonymous Free lane
// (1 render a day) and queues an OpenAI gpt-image-1 render in waitUntil;
// GET /api/render/:id polls; GET /api/usage reads the allowance; GET
// /files/<render_id>/… streams the stored images; the hourly cron purges
// photos and renders after 24 h. Contract: .shipsite/plan/backend-contract.md;
// metering shapes (X-Allowance-* headers, login_required …) from the tool spec.
import { json, currentVisitor, newVisitor, withVisitorCookie, renderId, allowanceHeaders } from "./util.mjs";
import { incrementUsage, usageCount, rateHit } from "./store.mjs";

export const STYLES = [
  "Minimalist", "Scandinavian", "Industrial", "Japandi", "Mid-century modern",
  "Bohemian", "Coastal", "Farmhouse", "Art deco", "Wabi-sabi", "Maximalist", "Rustic",
];

// Only a corrupt or truncated upload is refused (P17: a tool never greys out
// on input it can read); the contract's 8 MB cap holds. Phone photos land in
// the 2-8 MB range, but a 1 MB photo can render all the same.
const MIN_BYTES = 64_000;
const MAX_BYTES = 8_388_608;
const DAY_MS = 24 * 60 * 60 * 1000;

const dayPeriod = () => new Date().toISOString().slice(0, 10);

export function promptFor(style) {
  return [
    `Redesign the interior in this photo as a ${style} room.`,
    "Keep the exact same room geometry: same walls, windows, doors, ceiling, floor plan and camera angle; do not move or remove the architecture.",
    `Refurnish and restyle the space faithfully as ${style}: furniture, textiles, colours, materials, lighting and decor that belong to that style.`,
    "Photorealistic interior photography, natural light, sharp detail; no text, no watermark, no people.",
  ].join(" ");
}

const IMAGE_BYTES = (b64) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
};

export async function handleRender(request, env, ctx) {
  if (!env.DB) return json({ error: "quota_unavailable" }, 503);
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) {
    return json({ error: "bad_request", detail: "missing photo or invalid style" }, 400);
  }
  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "bad_request", detail: "missing photo or invalid style" }, 400);
  }
  const style = String(form.get("style") || "");
  const photo = form.get("photo");
  if (!STYLES.includes(style)) return json({ error: "bad_request", detail: "missing photo or invalid style" }, 400);
  if (!(photo instanceof File)) return json({ error: "bad_request", detail: "missing photo or invalid style" }, 400);
  if (!["image/jpeg", "image/png"].includes(photo.type)) {
    return json({ error: "bad_request", detail: "photo must be image/jpeg or image/png" }, 400);
  }
  if (photo.size > MAX_BYTES) return json({ error: "file_too_large" }, 413);
  if (photo.size < MIN_BYTES) return json({ error: "bad_request", detail: "photo is unreadable or truncated" }, 400);
  if (!env.OPENAI_API_KEY) return json({ error: "openai_not_connected" }, 503);
  if (!env.PHOTOS) return json({ error: "r2_not_connected" }, 503);

  // Metering: every answer inside the allowance carries the X-Allowance-* headers.
  let aid = currentVisitor(request);
  let fresh = false;
  if (!aid) {
    aid = newVisitor();
    fresh = true;
  }
  const dayWindow = Math.floor(Date.now() / 1000 / 86400) * 86400;
  const resetsAt = new Date((dayWindow + 86400) * 1000).toISOString();
  const used = await usageCount(env.DB, aid, dayPeriod());
  if (used >= 1) {
    // The free-first launch has no sign-in, so the tool renders the resets_at
    // sentence from this body without the spec's sign-in button.
    return json({
      error: "login_required",
      allowance: { limit: 1, used, remaining: 0, period: "day", resets_at: resetsAt },
      sign_in: { tier: "free", limit: 30, period: "month" },
    }, 401, allowanceHeaders(0, 1, "day", "anonymous"));
  }
  const hourly = await rateHit(env.DB, `render:${aid}`, 10, 3600);
  if (!hourly.allowed) {
    return json({ error: "quota_exceeded", detail: "too many renders in the last hour" }, 429, allowanceHeaders(0, 1, "day", "anonymous"));
  }
  const cap = Number(env.SITE_DAILY_CAP) > 0 ? Number(env.SITE_DAILY_CAP) : 200;
  const siteGate = await rateHit(env.DB, "site_daily", cap, 86400);
  if (!siteGate.allowed) {
    return json({ error: "site_daily_cap", resets_at: resetsAt, upgrade: null }, 429, allowanceHeaders(0, cap, "day", "anonymous"));
  }

  const id = renderId();
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO renders (render_id, style, status, result_key, original_key, owner_id, created_at) VALUES (?1, ?2, 'queued', NULL, ?3, NULL, ?4)"
  ).bind(id, style, `r_${id}/orig.jpg`, now).run();
  const bytes = await photo.arrayBuffer();
  ctx.waitUntil(generate(env, { id, style, photoType: photo.type, origKey: `r_${id}/orig.jpg` }, bytes));
  await incrementUsage(env.DB, aid, dayPeriod());
  let response = json(
    { render_id: id, status: "queued", poll_url: `/api/render/${id}` },
    200,
    allowanceHeaders(Math.max(0, 1 - (used + 1)), 1, "day", "anonymous")
  );
  if (fresh) response = withVisitorCookie(response, aid);
  return response;
}

async function generate(env, job, bytes) {
  const { id, style, photoType, origKey } = job;
  const renderKey = `r_${id}/render.png`;
  const set = (status, error) =>
    env.DB.prepare("UPDATE renders SET status = ?2, error = ?3 WHERE render_id = ?1").bind(id, status, error ?? null).run();
  try {
    await env.PHOTOS.put(origKey, bytes, { httpMetadata: { contentType: photoType } });
    await set("running", null);
    const form = new FormData();
    form.append("model", "gpt-image-1");
    form.append("prompt", promptFor(style));
    form.append("image", new Blob([bytes], { type: photoType }), photoType === "image/png" ? "photo.png" : "photo.jpg");
    form.append("size", "1024x1024"); // the Free lane; Studio's 1536x1024 high arrives with the paid tiers
    form.append("quality", "medium");
    form.append("n", "1");
    const api = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: form,
    });
    if (!api.ok) {
      await set("failed", "generation_failed");
      return;
    }
    const data = await api.json();
    const b64 = data && data.data && data.data[0] && data.data[0].b64_json;
    if (!b64) {
      await set("failed", "generation_failed");
      return;
    }
    await env.PHOTOS.put(renderKey, IMAGE_BYTES(b64), { httpMetadata: { contentType: "image/png" } });
    await env.DB.prepare("UPDATE renders SET status = ?2, result_key = ?3, error = NULL WHERE render_id = ?1")
      .bind(id, "done", renderKey)
      .run();
  } catch {
    try {
      await set("failed", "generation_failed");
    } catch {
      // the row keeps its queued status; the 24 h purge keeps R2 clean
    }
  }
}

export async function handleRenderStatus(request, env, id) {
  if (!env.DB) return json({ error: "quota_unavailable" }, 503);
  if (!/^r_[0-9a-f]{16}$/.test(id || "")) return json({ error: "render_not_found" }, 404);
  const row = await env.DB.prepare("SELECT status, result_key, original_key, error FROM renders WHERE render_id = ?1").bind(id).first();
  if (!row) return json({ error: "render_not_found" }, 404);
  if (row.status === "done") {
    return json({ status: "done", result_url: `/files/${row.result_key}`, original_url: `/files/${row.original_key}`, error: null });
  }
  if (row.status === "failed") {
    return json({ status: "failed", result_url: null, original_url: null, error: row.error || "generation_failed" });
  }
  return json({ status: "running", result_url: null, original_url: null, error: null });
}

export async function handleUsage(request, env) {
  // Whether the render path is connected: the model key and the photo store.
  // The tool reads this before an upload so an unconnected site says so at
  // once (data-tool-blocker) instead of failing after the wait.
  const renderBlocker = !(env.OPENAI_API_KEY || env.LLM_API_KEY)
    ? "openai_not_connected"
    : !env.PHOTOS
      ? "r2_not_connected"
      : "";
  if (!env.DB) {
    return json({
      anonymous_daily_remaining: 1,
      signed_in_monthly_remaining: null,
      tier: "free",
      render_ready: renderBlocker === "",
      render_blocker: renderBlocker || null,
    });
  }
  const aid = currentVisitor(request);
  const used = aid ? await usageCount(env.DB, aid, dayPeriod()) : 0;
  const remaining = Math.max(0, 1 - used);
  return json(
    {
      anonymous_daily_remaining: remaining,
      signed_in_monthly_remaining: null,
      tier: "free",
      render_ready: renderBlocker === "",
      render_blocker: renderBlocker || null,
    },
    200,
    allowanceHeaders(remaining, 1, "day", "anonymous")
  );
}

export async function handleFile(request, env, key) {
  if (!env.PHOTOS) return json({ error: "not_found" }, 404);
  if (!/^r_[0-9a-f]{16}\/(orig\.(jpg|png)|render\.png)$/.test(key || "")) return json({ error: "not_found" }, 404);
  const object = await env.PHOTOS.get(key);
  if (!object) return json({ error: "not_found" }, 404);
  const headers = new Headers();
  headers.set("content-type", (object.httpMetadata && object.httpMetadata.contentType) || "application/octet-stream");
  headers.set("cache-control", "private, max-age=300");
  return new Response(object.body, { headers });
}

export async function handleScheduled(env) {
  if (!env.PHOTOS || !env.DB) return;
  const cutoff = Date.now() - DAY_MS;
  let cursor;
  do {
    const list = await env.PHOTOS.list({ cursor });
    const stale = list.objects.filter((o) => o.uploaded.getTime() < cutoff).map((o) => o.key);
    for (let i = 0; i < stale.length; i += 500) await env.PHOTOS.delete(stale.slice(i, i + 500));
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  await env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?1").bind(Math.floor(Date.now() / 1000) - 2 * 3600).run();
  await env.DB.prepare("DELETE FROM usage_counters WHERE period < ?1").bind(new Date(Date.now() - 90 * DAY_MS).toISOString().slice(0, 7)).run();
}
