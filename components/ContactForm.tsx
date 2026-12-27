"use client";

import { useState } from "react";
import { jsonInit, requestJson } from "@/lib/requestJson";

export default function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  // "Message sent" only on the server's word: it answers 200 once the mail provider has taken the message. On any
  // failure the text stays in the form, so the guest can try again or copy it into an email.
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    setError(null);
    const result = await requestJson(
      "/api/public-proxy/public/contact",
      jsonInit("POST", { name: data.get("name"), email: data.get("email"), message: data.get("message") }),
      "Your message could not be sent. Please email or call us instead."
    );
    if (!result.ok) {
      setStatus("idle");
      setError(result.error);
      return;
    }
    form.reset();
    setStatus("sent");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <input
          type="text"
          name="name"
          placeholder="Your name"
          minLength={2}
          maxLength={100}
          aria-label="Your name"
          required
          className="w-full bg-transparent border-b border-cream/25 py-2 text-cream placeholder:text-cream/40 focus:outline-none focus:border-coral"
        />
      </div>
      <div>
        <input
          type="email"
          name="email"
          placeholder="Email"
          maxLength={200}
          aria-label="Email"
          required
          className="w-full bg-transparent border-b border-cream/25 py-2 text-cream placeholder:text-cream/40 focus:outline-none focus:border-coral"
        />
      </div>
      <div>
        <textarea
          name="message"
          placeholder="Message"
          minLength={10}
          maxLength={4000}
          aria-label="Message"
          required
          rows={4}
          className="w-full bg-transparent border-b border-cream/25 py-2 text-cream placeholder:text-cream/40 focus:outline-none focus:border-coral resize-none"
        />
      </div>
      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-6 py-2.5 text-sm font-medium disabled:opacity-60"
      >
        {status === "sending" ? "Sending…" : "Send a Message"}
      </button>
      {status === "sent" && (
        <p role="status" className="text-sm text-cream/90">
          Message sent. We will answer you by email.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-coral">
          {error}
        </p>
      )}
    </form>
  );
}
