"use client";

import { useState } from "react";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";

// Admin-forced reset for when the current password can't be trusted (lost device, suspected
// compromise) or as the other half of closing access for someone who just left, alongside
// UserActiveToggle — no current-password check, unlike the self-service form on /admin/account.
export default function ResetPasswordButton({ userId, email }: { userId: string; email?: string | null }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [asking, setAsking] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  async function handleReset(): Promise<string | null> {
    if (newPassword.length < 8) return "The password needs at least 8 characters.";

    setSaving(true);
    setError(null);
    setMessage(null);

    const result = await adminRequest(`/users/${userId}/password`, adminJsonInit("PATCH", { newPassword }), "Could not reset this user's password.");
    setSaving(false);
    if (!result.ok) return result.error;
    setMessage("Password reset — they'll need to sign in again.");
    return null;
  }

  function close() {
    setAsking(false);
    setNewPassword("");
  }

  return (
    <span>
      <button
        type="button"
        onClick={() => setAsking(true)}
        disabled={saving}
        className="text-xs text-cream/70 hover:text-coral transition-colors disabled:opacity-50"
      >
        {saving ? "…" : "Reset password"}
      </button>
      {asking && (
        <ConfirmActionDialog
          eyebrow="Account"
          title="Set a new password for this user"
          confirmLabel="Reset password"
          busyLabel="Saving…"
          action={handleReset}
          onDone={close}
          onBack={close}
        >
          <label className="block text-sm text-cream/70">
            New password (at least 8 characters)
            {/* Names the account being changed, so the browser neither fills the signed-in administrator's
                saved password nor offers to replace it with this one. */}
            <input type="text" name="username" autoComplete="username" value={email ?? ""} readOnly hidden tabIndex={-1} aria-hidden="true" />
            <input
              type="password"
              name="reset-new-password"
              autoFocus
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-lg bg-ink border border-cream/20 px-3 py-2 text-cream"
            />
          </label>
        </ConfirmActionDialog>
      )}
      {message && <span className="block text-xs text-sea mt-1">{message}</span>}
      {error && <span className="block text-xs text-coral mt-1">{error}</span>}
    </span>
  );
}
