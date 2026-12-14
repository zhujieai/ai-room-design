// The site's API surface, answered by worker.mjs before the asset layer.
// Returns null for anything that is not an API/files path, so pages keep
// flowing through env.ASSETS untouched.
import { handleRender, handleRenderStatus, handleUsage, handleFile } from "./render.mjs";
import { handleContact, handleEvents } from "./platform.mjs";
import { handleAuthConfig, handleAuthStart, handleAuthCallback, handleAuthMe, handleAuthLogout } from "./auth.mjs";
import { handlePay } from "./pay.mjs";
import { json } from "./util.mjs";

export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/render" && method === "POST") return handleRender(request, env, ctx);
  if (path.startsWith("/api/render/") && method === "GET") {
    return handleRenderStatus(request, env, path.slice("/api/render/".length));
  }
  if (path === "/api/usage" && method === "GET") return handleUsage(request, env);
  if (path.startsWith("/files/") && method === "GET") return handleFile(request, env, path.slice("/files/".length));
  if (path === "/api/_site/contact" && method === "POST") return handleContact(request, env);
  if (path === "/api/_site/contact") return json({ error: "method_not_allowed" }, 405);
  if (path === "/api/_site/events" && method === "POST") return handleEvents(request, env);
  if (path === "/api/_site/events") return json({ error: "method_not_allowed" }, 405);
  if (path === "/api/auth/config" && method === "GET") return handleAuthConfig(request, env);
  if (path === "/api/auth/google/start" && method === "GET") return handleAuthStart(request, env, url);
  if (path === "/api/auth/google/callback" && method === "GET") return handleAuthCallback(request, env, url);
  if (path === "/api/auth/me" && method === "GET") return handleAuthMe(request, env);
  if (path === "/api/auth/logout" && method === "POST") return handleAuthLogout(request, env, url);
  if (path === "/api/pay" || path.startsWith("/api/pay/")) return handlePay(request, env, path, method);
  return null;
}
