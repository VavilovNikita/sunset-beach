"use client";

import { useState, Suspense, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { jsonInit, requestJson } from "@/lib/requestJson";

const INPUT = "w-full rounded-lg bg-ink border border-cream/20 px-3 py-2 text-cream";

// Opening the emailed link asks for the account's password instead of confirming by itself. Anybody can register
// somebody else's address with a password of their own; whoever holds this link owns the mailbox, so the password
// chosen here is the one that counts (POST /guest-auth/verify). It signs the guest in, no separate step.
function VerifyBody() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await requestJson("/api/guest-session/verify", jsonInit("POST", { token, password }), "Invalid or expired verification token.");
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDone(true);
    router.push("/guest/account");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <p className="eyebrow text-sea mb-2 text-center">Guest account</p>
        <h1 className="font-display italic text-3xl mb-8 text-center">Confirm your email</h1>

        <div className="bg-ink2/60 border border-cream/10 rounded-xl p-6 space-y-4">
          {!token ? (
            <p className="text-coral">This verification link is missing its token.</p>
          ) : done ? (
            <p className="text-cream/90">Confirmed! Taking you to your account…</p>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <p className="text-sm text-cream/70">Choose the password for your account to finish.</p>
              <label className="block text-sm text-cream/70">
                Password
                <input
                  type="password"
                  autoComplete="new-password"
                  maxLength={200}
                  className={INPUT}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <label className="block text-sm text-cream/70">
                Repeat it
                <input
                  type="password"
                  autoComplete="new-password"
                  maxLength={200}
                  className={INPUT}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
              {error && (
                <p role="alert" className="text-sm text-coral">
                  {error}
                </p>
              )}
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-coral py-2 font-medium disabled:opacity-50">
                {busy ? "Saving…" : "Confirm and sign in"}
              </button>
            </form>
          )}
          {!done && (
            <p className="text-sm text-cream/50 text-center">
              <Link href="/login" className="text-coral hover:underline">
                Back to sign in
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function GuestVerifyPage() {
  return (
    <Suspense fallback={null}>
      <VerifyBody />
    </Suspense>
  );
}
