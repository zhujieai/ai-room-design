// The site's own chrome: the header row (the paint-chip brand, the config's
// nav links with aria-current, the account area at the right end, one drawer
// on a phone) and the footer's link columns with the small print. Composed on
// the layout kit's Header/Footer/Brand parts; every word a visitor reads here
// comes from lib/ui-strings.ts, every link from lib/site-config.json. The
// active page's path arrives as a prop from the page, so this stays a server
// component.
import { Brand, Footer, Header } from "@/components/Layout";
import { AccountArea } from "@/components/AccountArea";
import { uiStringsFor } from "@/lib/ui-strings";
import siteConfig from "@/lib/site-config.json";

type RawLink = { label?: string; title?: string; href?: string };
type RawGroup = { label?: string; title?: string; links?: RawLink[] };

type SiteConfigShape = {
  brandName?: string;
  brandLogo?: string | null;
  nav?: RawLink[];
  navGroups?: RawGroup[];
  footerGroups?: RawGroup[];
  footerNote?: string | null;
};

const config = siteConfig as unknown as SiteConfigShape;

const brandName = config.brandName ?? "AI Room Design";
const labelOf = (link: RawLink) => link.label ?? link.title ?? "";
const hrefOf = (link: RawLink) => link.href ?? "/";
const groupLabel = (group: RawGroup | undefined, fallback: string) =>
  group?.label ?? group?.title ?? fallback;

function navLink(item: RawLink, active?: string) {
  return (
    <a key={hrefOf(item)} href={hrefOf(item)} aria-current={active === hrefOf(item) ? "page" : undefined}>
      {labelOf(item)}
    </a>
  );
}

export function SiteHeader({ active }: { active?: string }) {
  const ui = uiStringsFor();
  const firstGroup = config.navGroups?.[0];
  const group = firstGroup
    ? { label: groupLabel(firstGroup, ui.footer.explore), links: (firstGroup.links ?? []).map((item) => navLink(item, active)) }
    : undefined;
  return (
    <>
      <a className="t-skip" href="#main">{ui.skip}</a>
      <Header
        brand={
          <Brand
            name={brandName}
            href="/"
            logo={<img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={28} height={28} />}
          />
        }
        links={config.nav?.map((item) => navLink(item, active))}
        group={group}
        actions={<AccountArea />}
        menuLabel={ui.header.openMenu}
      />
    </>
  );
}

export function SiteFooter() {
  const ui = uiStringsFor();
  return (
    <Footer
      smallprint={
        <>
          {config.footerNote ? <span className="ftr-note">{config.footerNote}</span> : null}
          <span>© {new Date().getFullYear()} {brandName}</span>
        </>
      }
    >
      {(config.footerGroups ?? []).map((group) => (
        <div className="ftr-col" key={groupLabel(group, "links")}>
          <p className="ftr-title">{groupLabel(group, ui.footer.explore)}</p>
          <ul className="ftr-list">{(group.links ?? []).map((item) => navLink(item))}</ul>
        </div>
      ))}
    </Footer>
  );
}
