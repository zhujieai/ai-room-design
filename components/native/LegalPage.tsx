import type { NativeRouteProps } from "./registry";
import { Section, Points, Faq, inline, type FaqEntry } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

// The legal pages are documents, not compositions: the policy's own headings,
// its item lists, and — on the refund page — its request steps and its
// questions. Each page's h1 and its action link (when the copy declares one)
// sit on the first screen; the sections follow in the approved order.

function LegalDoc({ content, active }: NativeRouteProps & { active?: string }) {
  const ui = uiStringsFor();
  const ctas = content.ctas ?? [];
  const primaryCta = ctas.find((cta) => cta.primary) ?? ctas[0];
  const faq: FaqEntry[] = (content.faq ?? []).map((entry) => ({
    question: entry.question,
    answer: entry.answer,
  }));
  return (
    <>
      <SiteHeader active={active} config={siteConfig} />
      <main id="main">
        <article>
        <Section id="doc-top" level={1} title={content.h1} lead={content.heroText}>
          {primaryCta ? (
            <p className="doc-ctas">
              {primaryCta.primary ? (
                <a className="ss-primary" href={primaryCta.href}>
                  {primaryCta.label}
                </a>
              ) : (
                <a className="t-quiet" href={primaryCta.href}>
                  {primaryCta.label}
                </a>
              )}
            </p>
          ) : null}
        </Section>
        {content.sections.map((section) => {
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
          return (
            <Section key={section.id} id={section.id} title={section.title}>
              {section.body ? <p>{inline(section.body)}</p> : null}
              {(section.items ?? []).map((item) => (
                <div key={item.title} className="ss-doc-item">
                  <h3>{item.title}</h3>
                  <p>{inline(item.body)}</p>
                </div>
              ))}
            </Section>
          );
        })}
        {faq.length ? (
          <Section id="doc-faq" title={ui.doc.faqTitle}>
            <Faq items={faq} />
          </Section>
        ) : null}
        </article>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}

export function PrivacyPage(props: NativeRouteProps) {
  return <LegalDoc {...props} active="/privacy/" />;
}

export function TermsPage(props: NativeRouteProps) {
  return <LegalDoc {...props} active="/terms/" />;
}

export function CookiesPage(props: NativeRouteProps) {
  return <LegalDoc {...props} active="/cookies/" />;
}

export function RefundPage(props: NativeRouteProps) {
  return <LegalDoc {...props} active="/refund/" />;
}
