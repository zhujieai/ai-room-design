import type { ReactNode } from "react";

import type { NativeRouteProps } from "./registry";
import { Section, Plans, PlanCard, Faq, inline, type FaqEntry } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

// The pricing page's job: three plan cards side by side on one screen, the
// monthly/yearly switch beside the compact headline, one comparison table, a
// trust line, and the billing FAQ. Figures come from the approved copy — the
// same numbers checkout would charge. Sales are not open yet (no payment keys
// are connected), so the paid cards carry the honest not-on-sale note and the
// page's one real action is "Start free", which leads to the tool.

type PlanItem = { title?: string; body?: string };

/** An approved body split into its sentences, each one feature bullet. */
const sentences = (body: string): string[] =>
  body
    .split(/(?<=[.!?])\s+(?=[A-Z0-9$])/)
    .map((s) => s.trim())
    .filter(Boolean);

export default function PricingPage({ content }: NativeRouteProps) {
  const ui = uiStringsFor();
  const items = (content.sections.find((section) => section.id === "plans")?.items ?? []) as PlanItem[];
  const freeCta = content.ctas?.find((cta) => !cta.action);
  const perMonth = "/month";
  const saveLine = (pct: string, amount: string) =>
    `${ui.pricing.save.replace("{pct}", pct)} — ${ui.pricing.yearlyNote.replace("yearly", `$${amount} yearly`)}`;
  const proBadge: ReactNode = <span className="ss-plan-badge">{ui.pricing.recommended}</span>;
  const notOnSale: ReactNode = <p className="ss-plan-note">{ui.pricing.comingSoon}</p>;

  const cards: ReactNode[] = items.map((item, index) => {
    const body = item.body ?? "";
    if (index === 0) {
      // Free — the plan a visitor can use right now, so it carries the page's one action.
      return (
        <PlanCard
          key="free"
          name={item.title ?? "Free"}
          price="$0"
          features={sentences(body)}
          action={
            <a className="ss-primary" href={freeCta?.href ?? "/"}>
              {freeCta?.label ?? "Start free"}
            </a>
          }
        />
      );
    }
    if (index === 1) {
      // Pro monthly — the entry offer: intro price as the headline figure, the
      // regular price struck beside it, "then" line under it.
      return (
        <PlanCard
          key="pro-month"
          name={
            <>
              Pro {proBadge}
            </>
          }
          price={
            <>
              <s>$9</s> $5
            </>
          }
          period={perMonth}
          terms={`${ui.pricing.thenLine.replace("{price}", "$9")} — new customers only`}
          features={sentences(body)}
          featured
          billing="month"
        >
          {notOnSale}
        </PlanCard>
      );
    }
    if (index === 2) {
      // Pro yearly — the same plan on the yearly cycle.
      return (
        <PlanCard
          key="pro-year"
          name={<>Pro {proBadge}</>}
          price="$7.50"
          period={perMonth}
          terms={saveLine("17", "90")}
          features={sentences(body)}
          billing="year"
        >
          {notOnSale}
        </PlanCard>
      );
    }
    if (index === 3) {
      // Studio monthly.
      return (
        <PlanCard
          key="studio-month"
          name="Studio"
          price="$19"
          period={perMonth}
          features={sentences(body)}
          billing="month"
        >
          {notOnSale}
        </PlanCard>
      );
    }
    // Studio yearly.
    return (
      <PlanCard
        key="studio-year"
        name="Studio"
        price="$15.83"
        period={perMonth}
        terms={saveLine("17", "190")}
        features={sentences(body)}
        billing="year"
      >
        {notOnSale}
      </PlanCard>
    );
  });

  return (
    <>
      <SiteHeader active="/pricing/" config={siteConfig} />
      <main id="main">
        <Section id="pricing-top" level={1} title={content.h1} lead={content.heroText} />
        {content.sections.map((section) => {
          if (section.id === "plans") {
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body} band>
                <Plans periods={{ month: ui.pricing.monthly, year: ui.pricing.yearly }}>{cards}</Plans>
              </Section>
            );
          }
          if (section.id === "comparison" && section.table) {
            const table = section.table;
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                <table>
                  <caption>{table.caption}</caption>
                  <thead>
                    <tr>
                      {table.columns.map((column) => (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, index) => (
                      <tr key={index}>
                        {row.cells.map((cell, cellIndex) =>
                          cellIndex === 0 ? <th key={cellIndex} scope="row">{cell}</th> : <td key={cellIndex}>{cell}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Section>
            );
          }
          if (section.id === "faq") {
            const faq: FaqEntry[] = (content.faq ?? []).map((entry) => ({
              question: entry.question,
              answer: entry.answer,
            }));
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                <Faq items={faq} />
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
