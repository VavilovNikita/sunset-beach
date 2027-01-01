"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminRequest, adminJsonInit } from "@/lib/adminFetch";
import type { User } from "@/lib/types";

// The address a member of staff signs in with (PATCH /users/{id}/email, ADMIN). Same shape as UserNameField. Changing
// it ends every session the person has, the administrator's own included when it is their row - said before Save.
// Only for an account that has an email; one without is given a login by GrantCredentialsButton.
export default function UserEmailField({ userId, email, isSelf }: { userId: string; email: string; isSelf: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(email);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit() {
    setValue(email);
    setError(null);
    setEditing(true);
  }

  async function handleSave() {
    const next = value.trim();
    if (next === "") {
      setError("An email is required.");
      return;
    }
    if (next.toLowerCase() === email.toLowerCase()) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setError(null);
    const result = await adminRequest<User>(`/users/${userId}/email`, adminJsonInit("PATCH", { email: next }), "Could not change the email.");
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setEditing(false);
    if (isSelf) router.push("/login");
    router.refresh();
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={startEdit}
        title="Change the email this person signs in with"
        className="text-xs px-2.5 py-1 rounded-lg border border-cream/20 text-cream/70 transition-colors hover:border-coral hover:text-coral"
      >
        {email}
      </button>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <input
        type="email"
        aria-label="Email"
        maxLength={200}
        autoFocus
        autoComplete="off"
        value={value}
        disabled={saving}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") handleSave();
          if (e.key === "Escape") setEditing(false);
        }}
        className="w-64 max-w-full bg-ink2 border border-cream/20 rounded-lg px-2 py-1 text-cream text-xs focus:outline-none focus:border-coral"
      />
      <button type="button" onClick={handleSave} disabled={saving} className="text-xs text-sea hover:text-coral transition-colors disabled:opacity-60">
        {saving ? "…" : "Save"}
      </button>
      <button type="button" onClick={() => setEditing(false)} disabled={saving} className="text-xs text-cream/50 hover:text-cream transition-colors">
        Cancel
      </button>
      <span className="basis-full text-xs text-cream/50">
        {isSelf ? "You will be signed out and sign in again with the new email." : "They will be signed out and sign in with the new email. The password stays."}
      </span>
      {error && <span role="alert" className="basis-full text-xs text-coral">{error}</span>}
    </span>
  );
}
