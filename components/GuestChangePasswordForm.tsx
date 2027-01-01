"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { jsonInit, requestJson } from "@/lib/requestJson";

// Mirrors components/admin/ChangePasswordForm.tsx exactly, pointed at the guest-account route.
export default function GuestChangePasswordForm() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(false);

    const result = await requestJson("/api/guest-session/change-password", { credentials: "include", ...jsonInit("POST", { currentPassword, newPassword }) }, "Could not change password.");
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setSuccess(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
      <div>
        <label htmlFor="guest-change-password-form-current-password" className="eyebrow text-cream/60 block mb-1">Current password</label>
        <input
          id="guest-change-password-form-current-password"
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="w-full bg-transparent border-b border-cream/25 py-2 text-cream focus:outline-none focus:border-coral"
        />
      </div>
      <div>
        <label htmlFor="guest-change-password-form-new-password" className="eyebrow text-cream/60 block mb-1">New password</label>
        <input
          id="guest-change-password-form-new-password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full bg-transparent border-b border-cream/25 py-2 text-cream focus:outline-none focus:border-coral"
        />
      </div>

      {error && <p className="text-sm text-coral">{error}</p>}
      {success && <p className="text-sm text-sea">Password changed.</p>}

      <button
        type="submit"
        disabled={submitting}
        className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-6 py-2.5 text-sm font-medium disabled:opacity-60"
      >
        {submitting ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
