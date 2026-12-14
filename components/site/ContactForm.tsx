"use client";

// The contact page's working form: posts {email, message} to the site's own
// Worker (/api/_site/contact), which stores it in D1 and answers whether the
// message was stored. Every word comes from lib/ui-strings.ts via props.
import { useState, type FormEvent } from "react";

import { Fields, Field } from "@/components/Layout";
import type { UiStrings } from "@/lib/ui-strings";

type ContactState = "idle" | "sending" | "sent" | "error";

export default function ContactForm({ ui }: { ui: UiStrings }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<ContactState>("idle");
  const [status, setStatus] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();
    if (!cleanEmail || !cleanMessage) {
      setState("error");
      setStatus(ui.contact.fillBoth);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setState("error");
      setStatus(ui.contact.invalidEmail);
      return;
    }
    setState("sending");
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, message: cleanMessage }),
      });
      if (!res.ok) throw new Error(`contact_${res.status}`);
      setState("sent");
      setStatus(ui.contact.sent.replace("{email}", cleanEmail));
      setMessage("");
    } catch {
      setState("error");
      setStatus(ui.contact.sendFailed);
    }
  }

  return (
    <form data-shipsite-contact onSubmit={onSubmit} noValidate>
      <Fields>
        <Field label={ui.contact.emailLabel} htmlFor="contact-email">
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder={ui.contact.emailPlaceholder}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label={ui.contact.messageLabel} htmlFor="contact-message">
          <textarea
            id="contact-message"
            name="message"
            rows={7}
            placeholder={ui.contact.messagePlaceholder}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Field>
      </Fields>
      <button type="submit" className="ss-primary" disabled={state === "sending"} aria-busy={state === "sending" || undefined}>
        {state === "sending" ? ui.contact.sending : ui.contact.submit}
      </button>
      <p
        className="t-status"
        data-shipsite-status
        role="status"
        aria-live="polite"
        data-ok={state === "sent" ? "true" : state === "error" ? "false" : undefined}
      >
        {status}
      </p>
    </form>
  );
}
