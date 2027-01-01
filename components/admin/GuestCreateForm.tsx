"use client";

import { useEffect, useRef, useState } from "react";
import { createGuest, searchGuests } from "@/lib/guestClient";
import Link from "next/link";
import { findDuplicates, type GuestDuplicate } from "@/lib/guestDuplicates";
import type { Guest } from "@/lib/types";

const DEBOUNCE_MS = 300;

// A card that looks like an existing one (same email, phone or name - lib/guestDuplicates.ts) is warned about before it
// is created, with a link to the card on file and a way to use it instead. Only a warning: two people genuinely share
// a phone number sometimes. Checked while typing and once more on submit, so a fast Create cannot get ahead of it.
// Reused both for plain "New guest" creation and for creating a guest straight from a booking's own snapshot fields -
// `initial` prefills and stays fully editable either way.
export default function GuestCreateForm({
  initial,
  onCreated,
  onCancel,
}: {
  initial?: { name?: string; email?: string | null; phone?: string | null };
  onCreated: (guest: Guest) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [notes, setNotes] = useState("");
  const [duplicates, setDuplicates] = useState<GuestDuplicate[]>([]);
  // What was typed when "Create anyway" was offered: another email, phone or name asks again.
  const [warnedAbout, setWarnedAbout] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const typed = `${name.trim()}|${email.trim()}|${phone.trim()}`;
  const warned = duplicates.length > 0 && warnedAbout === typed;

  async function findOnFile(): Promise<GuestDuplicate[]> {
    const queries = [email.trim(), phone.trim(), name.trim()].filter(Boolean);
    const results = await Promise.all(queries.map((q) => searchGuests(q)));
    // A failed search warns about nothing: the card can still be created.
    return findDuplicates({ name, email, phone }, results.flatMap((r) => (r.ok ? r.data : [])));
  }

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    let stale = false;
    debounceRef.current = setTimeout(async () => {
      const found = await findOnFile();
      if (stale) return;
      setDuplicates(found);
      setWarnedAbout(typed);
    }, DEBOUNCE_MS);
    return () => {
      stale = true;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    if (warnedAbout !== typed) {
      const found = await findOnFile();
      setDuplicates(found);
      setWarnedAbout(typed);
      if (found.length > 0) {
        setSubmitting(false);
        return; // the button now says "Create anyway"
      }
    }
    const result = await createGuest({
      name: name.trim(),
      email: email.trim() || null,
      phone: phone.trim() || null,
      notes: notes.trim() || null,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onCreated(result.data);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 bg-ink border border-cream/10 rounded-xl p-4">
      <div>
        <label htmlFor="guest-create-form-name" className="eyebrow text-cream/60 block mb-1">Name</label>
        <input
          id="guest-create-form-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoFocus
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm placeholder:text-cream/30"
        />
      </div>
      <div>
        <label htmlFor="guest-create-form-email" className="eyebrow text-cream/60 block mb-1">Email</label>
        <input
          id="guest-create-form-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm placeholder:text-cream/30"
        />
      </div>
      <div>
        <label htmlFor="guest-create-form-phone" className="eyebrow text-cream/60 block mb-1">Phone</label>
        <input
          id="guest-create-form-phone"
          type="text"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm placeholder:text-cream/30"
        />
      </div>
      <div>
        <label htmlFor="guest-create-form-notes" className="eyebrow text-cream/60 block mb-1">Notes</label>
        <textarea
          id="guest-create-form-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Staff notes — allergies, preferences, anything worth remembering"
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm placeholder:text-cream/30"
        />
      </div>
      {warned && (
        <div className="text-xs text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2 space-y-1.5">
          <p>There may be a card for this guest already:</p>
          <ul className="space-y-1">
            {duplicates.map(({ guest, same }) => (
              <li key={guest.id} className="flex items-center gap-3 flex-wrap">
                <span>
                  <Link href={`/admin/guests/${guest.id}`} target="_blank" className="underline underline-offset-2 hover:text-cream">
                    {guest.name}
                  </Link>{" "}
                  <span className="text-cream/50">
                    (same {same}
                    {guest.email || guest.phone ? `; ${[guest.email, guest.phone].filter(Boolean).join(", ")}` : ""})
                  </span>
                </span>
                <button type="button" onClick={() => onCreated(guest)} className="text-sea hover:text-coral transition-colors underline underline-offset-2">
                  Use this card
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <p className="text-xs text-coral">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting || !name.trim()}
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
        >
          {submitting ? "Creating…" : warned ? "Create anyway" : "Create guest"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="text-sm text-cream/50 hover:text-cream transition-colors">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
