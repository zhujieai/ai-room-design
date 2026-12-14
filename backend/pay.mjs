// /api/pay/* for this launch. The plans endpoint mirrors the approved pricing
// copy (content/pricing.json) so the numbers the site shows are the numbers
// the backend reports; no tier is for sale yet: the owner's Stripe keys are
// not connected and the launch gates buying off (free-first), so there are
// no checkout controls on the page and no products, prices or webhook
// registered. Every selling route answers an honest refusal until both of
// those change.
import { json } from "./util.mjs";

const PLANS = [
  {
    id: "free",
    name: "Free",
    price_usd: 0,
    period: "month",
    renders: "1 a day without sign-in; 30 a month signed in",
    downloads: "Standard resolution",
    priority_queue: false,
    commercial_use: false,
    styles: "12 popular styles",
    for_sale: false,
  },
  {
    id: "pro",
    name: "Pro",
    price_usd: 9,
    intro_usd: 5,
    intro_terms: "$5 for the first month, new customers only, then $9/mo",
    period: "month",
    renders_month: 90,
    downloads: "Standard resolution",
    priority_queue: true,
    commercial_use: true,
    styles: "Every style",
    for_sale: false,
  },
  {
    id: "pro-annual",
    name: "Pro yearly",
    price_usd: 90,
    monthly_equivalent_usd: 7.5,
    save_pct: 17,
    period: "year",
    renders_month: 80,
    downloads: "Standard resolution",
    priority_queue: true,
    commercial_use: true,
    styles: "Every style",
    for_sale: false,
  },
  {
    id: "studio",
    name: "Studio",
    price_usd: 19,
    period: "month",
    renders_month: 120,
    downloads: "High resolution",
    priority_queue: true,
    commercial_use: true,
    styles: "Every style",
    for_sale: false,
  },
  {
    id: "studio-annual",
    name: "Studio yearly",
    price_usd: 190,
    monthly_equivalent_usd: 15.83,
    save_pct: 17,
    period: "year",
    renders_month: 110,
    downloads: "High resolution",
    priority_queue: true,
    commercial_use: true,
    styles: "Every style",
    for_sale: false,
  },
];

export function handlePay(request, env, path, method) {
  switch (path) {
    case "/api/pay/plan":
      return json({
        project: env.SHIPSITE_PROJECT_ID ?? null,
        publicSalesAllowed: false,
        requiresBilling: false,
        plans: PLANS,
      });
    case "/api/pay/status":
      return json({ keysBound: false, mode: null, project: env.SHIPSITE_PROJECT_ID ?? null, products: [] });
    case "/api/pay/return":
      // A visitor landing here mid-payment gets a page, not raw JSON.
      return Response.redirect(new URL("/pricing/", request.url).href, 302);
    default:
      // /api/pay/checkout, /api/pay/portal, /api/pay/webhook
      return json({ error: "payments_not_connected" }, 503);
  }
}
