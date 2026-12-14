import type { NativeRouteProps } from "./registry";
import { Section, inline } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import ContactForm from "@/components/site/ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";

// The contact page's job: the working message form sits where the eye lands,
// and beside it an aside explains what to include for each kind of message.
// Below, one short section names what the site cannot help with.
export default function ContactPage({ content }: NativeRouteProps) {
  const ui = uiStringsFor();
  return (
    <>
      <SiteHeader active="/contact/" config={siteConfig} />
      <main id="main">
        <article>
        <Section id="contact-top" level={1} title={content.h1} lead={content.heroText} />
        {content.sections.map((section) => {
          if (section.id === "what-to-write") {
            return (
              <Section
                key={section.id}
                id={section.id}
                title={section.title}
                lead={section.body}
                band
                aside={
                  <ul className="ss-doc-list">
                    {(section.items ?? []).map((item) => (
                      <li key={item.title} className="ss-doc-item">
                        <h3>{item.title}</h3>
                        <p>{inline(item.body)}</p>
                      </li>
                    ))}
                  </ul>
                }
              >
                <ContactForm ui={ui} />
              </Section>
            );
          }
          return (
            <Section key={section.id} id={section.id} title={section.title}>
              <p>{inline(section.body)}</p>
            </Section>
          );
        })}
        </article>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
