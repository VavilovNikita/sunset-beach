"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";

// The no-login-to-login transition (see UserCreateInput's own comment: a dishwasher who becomes
// a receptionist) - only shown for a user with no email (UsersPage decides that), since PATCH
// /users/{id}/credentials only accepts the transition, not changing an existing login email.
export default function GrantCredentialsButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const result = await adminRequest(`/users/${userId}/credentials`, adminJsonInit("PATCH", { email, password }), "Could not grant login credentials.");
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    setEmail("");
    setPassword("");
    router.refresh();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs text-cream/70 hover:text-coral transition-colors"
      >
        Give login access
      </button>
    );
  }

  return (
    <div className="bg-ink border border-cream/10 rounded-lg p-3 space-y-2 max-w-xs">
      <p className="text-xs text-cream/50">Give {name} an email and password so they can sign in.</p>
      <form onSubmit={handleSubmit} className="space-y-2">
        <input aria-label="Email"
          type="email"
          required
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-2 py-1.5 text-sm text-cream focus:outline-none focus:border-coral"
        />
        <input aria-label="Temporary password"
          type="text"
          required
          minLength={8}
          placeholder="Temporary password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-2 py-1.5 text-sm text-cream focus:outline-none focus:border-coral"
        />
        {error && <p className="text-xs text-coral">{error}</p>}
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-1.5 text-xs font-medium disabled:opacity-60"
          >
            {submitting ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setError(null);
            }}
            className="text-xs text-cream/50 hover:text-cream transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
