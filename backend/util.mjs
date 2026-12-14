// Shared helpers for the site's own backend modules (worker.mjs + backend/*).
// ids: render "r_…", contact message "msg_…", page-event row "evs_…" — 16
// lowercase hex characters after the prefix. Visitor identity is the site's
// own `aid` cookie (Secure, HttpOnly, SameSite=Lax, one year).

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

export function hexId(bytes = 8) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const renderId = () => `r_${hexId(8)}`;
export const evtId = () => `evt_${hexId(8)}`;
export const msgId = () => `msg_${hexId(8)}`;
export const evsId = () => `evs_${hexId(8)}`;

export function cookieValue(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export const currentVisitor = (request) => cookieValue(request, "aid");
export const newVisitor = () => hexId(8);

export function withVisitorCookie(response, aid) {
  response.headers.append("set-cookie", `aid=${aid}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`);
  return response;
}

/** Reads a bounded JSON body, or form-encoded fields; null when absent, unparseable or oversized. */
export async function readBody(request, limit = 65536) {
  const type = request.headers.get("content-type") || "";
  try {
    if (type.includes("application/json")) {
      const text = await request.text();
      if (text.length > limit) return null;
      const parsed = JSON.parse(text);
      return parsed && typeof parsed === "object" ? parsed : null;
    }
    if (type.includes("form")) {
      const form = await request.formData();
      const body = {};
      for (const [key, value] of form.entries()) body[key] = typeof value === "string" ? value.slice(0, 4096) : "";
      return body;
    }
  } catch {
    return null;
  }
  return null;
}

/** The metering headers the room-redesign tool reads for its quiet allowance line. */
export const allowanceHeaders = (remaining, limit, period = "day", plan = "anonymous") => ({
  "x-allowance-remaining": String(remaining),
  "x-allowance-limit": String(limit),
  "x-allowance-period": period,
  "x-allowance-plan": plan,
});
