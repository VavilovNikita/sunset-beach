"use client";

import { useState } from "react";
import Link from "next/link";
import { jsonInit, requestJson } from "@/lib/requestJson";

export default function GuestRegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    const result = await requestJson<{ message?: string }>(
      "/api/guest-session/register",
      jsonInit("POST", { email, password, ...(name.trim() ? { name: name.trim() } : {}) }),
      "Could not register. Please try again."
    );
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    // Always the same generic message, regardless of what was actually true about this email
    // (free, already pending, or already verified) - see POST /guest-auth/register's own
    // description. Never returns a token: the account isn't usable until the guest clicks the
    // verification link.
    setMessage(typeof result.data?.message === "string" ? result.data.message : "If this email isn't already registered, we've sent a verification link.");
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <Link href="/" className="text-sm text-cream/50 hover:text-cream/80 transition-colors">
          ← The Sunset Beach
        </Link>
        <p className="eyebrow text-sea mb-2 text-center mt-6">Guest account</p>
        <h1 className="font-display italic text-3xl text-center mb-8">Create your account</h1>

        {message ? (
          <div className="bg-ink2/60 border border-cream/10 rounded-xl p-6 text-center">
            <p className="text-cream/90">{message}</p>
            <p className="text-sm text-cream/50 mt-4">
              Already verified?{" "}
              <Link href="/guest/login" className="text-coral hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 bg-ink2/60 border border-cream/10 rounded-xl p-6">
            <div>
              <label htmlFor="register-name" className="eyebrow text-cream/60 block mb-1">Name (optional)</label>
              <input
                id="register-name"
                type="text"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-transparent border-b border-cream/25 py-2 text-cream focus:outline-none focus:border-coral"
              />
            </div>
            <div>
              <label htmlFor="register-email" className="eyebrow text-cream/60 block mb-1">Email</label>
              <input
                id="register-email"
                type="email"
                name="email"
                autoComplete="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-transparent border-b border-cream/25 py-2 text-cream focus:outline-none focus:border-coral"
              />
            </div>
            <div>
              <label htmlFor="register-password" className="eyebrow text-cream/60 block mb-1">Password</label>
              <input
                id="register-password"
                type="password"
                name="new-password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-transparent border-b border-cream/25 py-2 text-cream focus:outline-none focus:border-coral"
              />
            </div>

            {error && <p className="text-sm text-coral">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-coral hover:bg-coraldeep transition-colors py-2.5 text-sm font-medium disabled:opacity-60"
            >
              {submitting ? "Creating account…" : "Create account"}
            </button>

            <p className="text-sm text-cream/50 text-center">
              Already have an account?{" "}
              <Link href="/guest/login" className="text-coral hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
