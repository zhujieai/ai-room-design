"use client";

// The site's own chrome: the header row (the paint-chip brand, the config's
// nav links with aria-current, one main action) and the footer (the config's
// link groups, the small print). The header reads the live path with
// usePathname, so this file is a client component; pages hand it `config`,
// so it never imports lib/site-config itself. While the site launches free
// first there is no account area here — sign-in returns with the accounts.

import { usePathname } from "next/navigation";
import { Brand, Footer, Header } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

/** "/pricing/" and "/pricing" are one page. */
const norm = (path: string) => (path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path);

export function SiteHeader({ active, config, currentPath }: { active?: string; config: SiteConfig; currentPath?: string }) {
  const ui = uiStringsFor();
  const pathname = usePathname();
  const here = norm(currentPath ?? pathname ?? active ?? "/");
  const navLink = (item: { label: string; href: string }) => (
    <a key={item.href} href={item.href} aria-current={here === norm(item.href) ? "page" : undefined}>
      {item.label}
    </a>
  );
  const group = config.navGroups?.[0];
  return (
    <>
      <a className="t-skip" href="#main">{ui.skip}</a>
      <Header
        brand={
          <Brand
            name={config.brandName}
            href="/"
            logo={<img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={28} height={28} />}
          />
        }
        links={(config.nav ?? []).map(navLink)}
        group={group ? { label: group.label, links: group.items.map(navLink) } : undefined}
        actions={
          <a className="ss-primary ss-header-cta" href={here === "/" ? "#tool" : "/"}>
            {ui.header.navRedesign}
          </a>
        }
        menuLabel={ui.header.openMenu}
      />
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const ui = uiStringsFor();
  return (
    <Footer
      smallprint={
        <>
          <span className="ftr-note">{ui.footer.tagline}</span>
          {config.footerNote ? <span>{config.footerNote}</span> : null}
          <span>© {new Date().getFullYear()} {config.brandName}</span>
        </>
      }
    >
      {(config.footerGroups ?? []).map((group) => (
        <div className="ftr-col" key={group.title}>
          <p className="ftr-title">{group.title}</p>
          <ul className="ftr-list">
            {group.links.map((item) => (
              <li key={item.href}>
                <a href={item.href}>{item.label}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Footer>
  );
}
