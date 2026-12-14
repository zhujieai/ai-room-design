import type { NativeRouteProps } from "./registry";
import { HeroTool, Section, Closing, Faq, Cards, Points, inline } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import RoomTool from "@/components/site/RoomTool";
import { uiStringsFor } from "@/lib/ui-strings";
import { styleById } from "@/lib/room-styles";

// The home page's one job: the room redesign tool, first and large.
// The first screen is the comp's: one compact serif title line, then the
// sample-board tool panel — nothing else above the tool. The approved copy's
// sections follow in their order (how it works, styles, FAQ), and the page
// ends back at the tool with its own verb.

/** A paint chip: the three material bands the tool's style chips use, drawn in code. */
function PaintChip({ styleId }: { styleId?: string }) {
  const style = styleId ? styleById(styleId) : undefined;
  if (!style) return null;
  return (
    <span className="ss-pchip" aria-hidden="true">
      <span className="ss-pchip-band" style={{ background: style.wall }} />
      <span className="ss-pchip-band" style={{ background: style.wood }} />
      <span className="ss-pchip-band" style={{ background: style.textile }} />
    </span>
  );
}

/** A section item: paint-chip card when its title names one of the 12 styles, plain card otherwise. */
function StyleCard({ title, body }: { title?: string; body?: string }) {
  const style = styleById((title ?? "").replace(/\s*style$/i, ""));
  return (
    <article className="ss-style-card">
      <PaintChip styleId={style?.id} />
      <h3>{title}</h3>
      <p>{inline(body)}</p>
    </article>
  );
}

export default function HomePage({ content }: NativeRouteProps) {
  const ui = uiStringsFor();
  const primaryCta = content.ctas?.[0];
  return (
    <>
      <SiteHeader active="/" config={siteConfig} />
      <main>
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <RoomTool ui={ui} />
        </HeroTool>
        {content.sections.map((section) => {
          if (section.id === "faq") {
            return (
              <Section key={section.id} id="faq" title={section.title} lead={section.body}>
                <Faq items={content.faq ?? []} />
              </Section>
            );
          }
          if (section.id === "try-it") {
            return (
              <Closing
                key={section.id}
                id="try-it"
                title={section.title}
                line={section.body}
                action={
                  <a className="ss-primary" href="#tool">
                    {primaryCta?.label ?? "Redesign my room"}
                  </a>
                }
              />
            );
          }
          if (section.steps?.length) {
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                <Points
                  ordered
                  items={section.steps.map((step, index) => ({
                    key: `step-${index}`,
                    title: step.title,
                    text: step.body,
                  }))}
                />
              </Section>
            );
          }
          if (section.items?.length) {
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body} band>
                <Cards>
                  {section.items.map((item, index) => (
                    <StyleCard key={item.title ?? index} title={item.title} body={item.body} />
                  ))}
                </Cards>
              </Section>
            );
          }
          return (
            <Section key={section.id} id={section.id} title={section.title}>
              <p>{inline(section.body)}</p>
            </Section>
          );
        })}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
