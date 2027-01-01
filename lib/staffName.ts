// How a member of staff is called on a screen: their name, and the email only for an account without one. The same
// person used to be "Anna" on one screen and "anna@..." on the next.
export function staffName(name: string | null | undefined, email: string | null | undefined): string {
  return name?.trim() || email?.trim() || "Unknown staff member";
}
