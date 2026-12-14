// lib/shipsite-funnel.js — the selling funnel's one delegate (platform-owned path;
// written into the tree because the build needs it: components/SiteEvents.tsx and
// lib/shipsite-events.ts import it and nothing else on this runner provides it).
// It reports paywall_shown and cta_click from the data-shipsite-paywall /
// data-shipsite-cta marks; the first install on a page wins.
export const eventAliases = {
  paywall_view: "paywall_shown",
  upgrade_click: "cta_click",
};

const funnelProps = (el) => {
  const props = {};
  const take = (attr, key) => {
    const value = el.getAttribute(attr);
    if (value) props[key] = value;
  };
  take("data-shipsite-moment", "moment");
  take("data-shipsite-offer", "offer");
  take("data-product", "product");
  take("data-variant", "variant");
  take("data-experiment", "experiment");
  return props;
};

export function installShipsiteFunnel(track, mayReport) {
  if (typeof document === "undefined") return null;
  const w = window;
  if (w.__shipsiteFunnelInstalled) return null; // the first install on a page wins
  w.__shipsiteFunnelInstalled = true;
  const report = (name, el) => {
    if (mayReport && !mayReport()) return;
    try {
      track(name, { ...funnelProps(el), path: w.location.pathname || "/" });
    } catch {
      /* the page keeps working */
    }
  };
  // paywall_shown: a marked paywall card when it enters the visitor's view, once per element.
  const seen = new WeakSet();
  const observe = (root) => {
    if (!root.querySelectorAll) return;
    for (const el of root.querySelectorAll("[data-shipsite-paywall]")) {
      if (seen.has(el)) continue;
      seen.add(el);
      report("paywall_shown", el);
    }
  };
  let observer = null;
  if (typeof IntersectionObserver === "function") {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) report("paywall_shown", entry.target);
      },
      { threshold: 0.25 }
    );
    const watch = (root) => {
      if (!root.querySelectorAll) return;
      for (const el of root.querySelectorAll("[data-shipsite-paywall]")) {
        if (seen.has(el)) continue;
        seen.add(el);
        observer.observe(el);
      }
    };
    watch(document);
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches("[data-shipsite-paywall]")) observer.observe(node);
          watch(node);
        }
    }).observe(document.body, { childList: true, subtree: true });
  } else {
    observe(document);
  }
  // cta_click: the press on a marked call to action, before navigation leaves.
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target instanceof Element ? event.target.closest("[data-shipsite-cta]") : null;
      if (target) report("cta_click", target);
    },
    true
  );
  return { observe };
}
