"use client";

import { stayStatusLabel } from "@/lib/stayStatus";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { updateGuest, deleteGuest } from "@/lib/guestClient";
import { formatDate } from "@/lib/formatDate";
import { formatTagsInput, isRepeatGuest, parseTagsInput } from "@/lib/guestProfile";
import { LIFECYCLE_EMAIL_LABELS, formatSentAt } from "@/lib/lifecycleEmails";
import VipBadge from "@/components/admin/VipBadge";
import type { GuestDetail } from "@/lib/types";
import { roomTypeSummary } from "@/lib/bookingRooms";
import { formatDateRange } from "@/lib/formatDate";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import { formatBaht } from "@/lib/money";

// The guest card: contact details plus this guest's entire stay history (every booking with
// this guestId, any status - cancelled included, see GuestDetail's own description). Each
// booking already shows its own totalPrice/status; deliberately no lifetime-spend/stay-count
// total here.
export default function GuestCard({ guest }: { guest: GuestDetail }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  function handleSaved() {
    setEditing(false);
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <div className="bg-ink2/40 border border-cream/10 rounded-xl p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <p className="eyebrow text-cream/60">Contact details</p>
            <VipBadge vip={guest.vip} />
            {isRepeatGuest(guest.bookings) && (
              <span className="rounded-full px-2.5 py-1 text-xs font-medium bg-sand/15 text-sand shrink-0">Repeat guest</span>
            )}
            <AccountBadge account={guest.account} />
          </div>
          {!editing && (
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-sm text-sea hover:text-coral transition-colors"
              >
                Edit
              </button>
              <DeleteGuestButton guestId={guest.id} guestName={guest.name} />
            </div>
          )}
        </div>

        {!editing ? (
          <div className="space-y-1 text-sm">
            <p className="text-cream">{guest.email || "No email on file"}</p>
            <p className="text-cream">{guest.phone || "No phone on file"}</p>
            {guest.dateOfBirth && <p className="text-cream/60">Born {formatDate(guest.dateOfBirth)}</p>}
            {guest.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {guest.tags.map((tag) => (
                  <span key={tag} className="rounded-full px-2.5 py-0.5 text-xs bg-cream/10 text-cream/80">
                    {tag}
                  </span>
                ))}
              </div>
            )}
            {guest.notes && <p className="text-cream/60 whitespace-pre-wrap mt-2">{guest.notes}</p>}
          </div>
        ) : (
          <GuestEditForm guest={guest} onSaved={handleSaved} onCancel={() => setEditing(false)} />
        )}
      </div>

      <div>
        <p className="eyebrow text-sea mb-3">
          Stay history <span className="text-cream/40">({guest.bookings.length})</span>
        </p>
        {guest.bookings.length === 0 ? (
          <p className="text-sm text-cream/40">No bookings linked to this guest yet.</p>
        ) : (
          <div className="space-y-2">
            {guest.bookings.map((b) => (
              <Link
                key={b.id}
                href={`/admin/bookings/${b.id}`}
                className="flex items-center justify-between gap-4 bg-ink2/40 border border-cream/10 rounded-xl p-4 text-sm hover:bg-cream/5 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-cream truncate">
                    {roomTypeSummary(b)} — {formatDateRange(b.checkIn, b.checkOut)}
                  </p>
                  <p className="text-xs text-cream/40">{stayStatusLabel(b)}</p>
                </div>
                <span className="text-cream shrink-0">{formatBaht(b.totalPrice)}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      <EmailHistory guest={guest} />
    </div>
  );
}

// Automated lifecycle emails (pre-arrival, post-stay, win-back) this guest was actually sent,
// newest first. Only a guest with a verified account can ever get one, so for everyone else the
// empty state says why rather than looking like nothing has happened yet.
function EmailHistory({ guest }: { guest: GuestDetail }) {
  const history = guest.emailHistory;
  const emptyText = !guest.account?.emailVerified
    ? "No automated emails — these only go to guests with a verified account."
    : guest.account.marketingEmailsOptOut
      ? "No automated emails sent. This guest has unsubscribed."
      : "No automated emails sent yet.";

  return (
    <div>
      <p className="eyebrow text-sea mb-3">
        Email history <span className="text-cream/40">({history.length})</span>
      </p>
      {history.length === 0 ? (
        <p className="text-sm text-cream/40">{emptyText}</p>
      ) : (
        <div className="space-y-2">
          {history.map((entry, i) => (
            <div
              key={`${entry.type}-${entry.sentAt}-${i}`}
              className="flex items-center justify-between gap-4 bg-ink2/40 border border-cream/10 rounded-xl p-4 text-sm"
            >
              <div className="min-w-0">
                <p className="text-cream truncate">{entry.subject}</p>
                <p className="text-xs text-cream/40">
                  {LIFECYCLE_EMAIL_LABELS[entry.type]}
                  {entry.bookingId && (
                    <>
                      {" · "}
                      <Link href={`/admin/bookings/${entry.bookingId}`} className="text-sea hover:text-coral transition-colors">
                        booking
                      </Link>
                    </>
                  )}
                </p>
              </div>
              <span className="text-cream/60 shrink-0">{formatSentAt(entry.sentAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Whether this guest has a self-service login on the public site. Nothing shown without one —
// most guests never register.
function AccountBadge({ account }: { account: GuestDetail["account"] }) {
  if (!account) return null;
  return account.emailVerified ? (
    <>
      <span className="rounded-full px-2.5 py-1 text-xs bg-sea/15 text-sea">Has account (verified)</span>
      {account.marketingEmailsOptOut && (
        <span className="rounded-full px-2.5 py-1 text-xs bg-cream/10 text-cream/60" title="Won't receive automated guest emails">
          Unsubscribed
        </span>
      )}
    </>
  ) : (
    <span className="rounded-full px-2.5 py-1 text-xs bg-amber-400/15 text-amber-400" title="Signed up but hasn't confirmed their email yet">
      Has account (unverified)
    </span>
  );
}

function GuestEditForm({
  guest,
  onSaved,
  onCancel,
}: {
  guest: GuestDetail;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(guest.name);
  const [email, setEmail] = useState(guest.email ?? "");
  const [phone, setPhone] = useState(guest.phone ?? "");
  const [notes, setNotes] = useState(guest.notes ?? "");
  const [vip, setVip] = useState(guest.vip);
  const [dateOfBirth, setDateOfBirth] = useState(guest.dateOfBirth ?? "");
  const [tags, setTags] = useState(formatTagsInput(guest.tags));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    const result = await updateGuest(guest.id, {
      name: name.trim(),
      email: email.trim() || null,
      phone: phone.trim() || null,
      notes: notes.trim() || null,
      vip,
      dateOfBirth: dateOfBirth || null,
      tags: parseTagsInput(tags),
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label htmlFor="guest-card-name" className="eyebrow text-cream/60 block mb-1">Name</label>
        <input
          id="guest-card-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="w-full bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label htmlFor="guest-card-email" className="eyebrow text-cream/60 block mb-1">Email</label>
        <input
          id="guest-card-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label htmlFor="guest-card-phone" className="eyebrow text-cream/60 block mb-1">Phone</label>
        <input
          id="guest-card-phone"
          type="text"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label htmlFor="guest-card-date-of-birth" className="eyebrow text-cream/60 block mb-1">Date of birth</label>
        <div className="flex items-center gap-3">
          <input
            id="guest-card-date-of-birth"
            type="date"
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
            className="bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm"
          />
          {dateOfBirth && (
            <button type="button" onClick={() => setDateOfBirth("")} className="text-sm text-cream/50 hover:text-cream transition-colors">
              Clear
            </button>
          )}
        </div>
      </div>
      <div>
        <label htmlFor="guest-card-tags" className="eyebrow text-cream/60 block mb-1">Tags</label>
        <input
          id="guest-card-tags"
          type="text"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="Comma-separated — honeymoon, repeat guest, …"
          className="w-full bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm placeholder:text-cream/30"
        />
      </div>
      <label className="flex items-center gap-2 text-sm text-cream">
        <input type="checkbox" checked={vip} onChange={(e) => setVip(e.target.checked)} className="accent-coral" />
        VIP
      </label>
      <div>
        <label htmlFor="guest-card-notes" className="eyebrow text-cream/60 block mb-1">Notes</label>
        <textarea
          id="guest-card-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm"
        />
      </div>
      {error && <p className="text-xs text-coral">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-cream/50 hover:text-cream transition-colors">
          Cancel
        </button>
      </div>
    </form>
  );
}

// Blocked server-side (409) while any booking, past or future, still references this guest -
// see GuestService#delete's own comment for why past stays count too. The 409's message already
// says so; this just surfaces it rather than pre-checking client-side.
function DeleteGuestButton({ guestId, guestName }: { guestId: string; guestName: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);

  return (
    <div className="text-right">
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="text-sm text-coral hover:text-coraldeep transition-colors"
      >
        Delete
      </button>
      {asking && (
        <ConfirmActionDialog
          eyebrow="Guest"
          title={`Delete ${guestName}?`}
          confirmLabel="Delete"
          busyLabel="Deleting…"
          action={async () => {
            const result = await deleteGuest(guestId);
            return result.ok ? null : result.error;
          }}
          onDone={() => router.push("/admin/guests")}
          onBack={() => setAsking(false)}
        >
          <p className="text-sm text-cream/60">This can&rsquo;t be undone.</p>
        </ConfirmActionDialog>
      )}
    </div>
  );
}
