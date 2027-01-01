// "Is this person on file already?" for the new guest card form: the same email, the same phone number however it is
// written, or the same name. Only a warning - two people can share a phone, and a name - so the form still creates.
import type { Guest } from "@/lib/types";

export type GuestDuplicate = { guest: Guest; same: string };

/** The number without spaces, +66 or a leading 0: "+66 81-111 2222" and "0811112222" are one. Short ones stay as typed. */
export function phoneKey(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const national = digits.replace(/^00/, "").replace(/^66/, "").replace(/^0/, "");
  return national.length >= 4 ? national : digits;
}

function textKey(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** The cards among `candidates` that look like the one being typed, each once, with what is the same. */
export function findDuplicates(
  typed: { name: string; email: string; phone: string },
  candidates: Guest[],
): GuestDuplicate[] {
  const found = new Map<string, GuestDuplicate>();
  for (const guest of candidates) {
    const same: string[] = [];
    if (textKey(typed.email) && textKey(typed.email) === textKey(guest.email)) same.push("email");
    if (phoneKey(typed.phone) && phoneKey(typed.phone) === phoneKey(guest.phone)) same.push("phone");
    if (textKey(typed.name) && textKey(typed.name) === textKey(guest.name)) same.push("name");
    if (same.length > 0) found.set(guest.id, { guest, same: same.join(" and ") });
  }
  return [...found.values()];
}
