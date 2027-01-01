import type { JobFunction, Role } from "@/lib/session";

// Every role there is, lowest first - the order the role lists on the Users pages show. The Record below is what makes
// a role added to the type and forgotten here a compile error.
export const ROLES: Role[] = ["STAFF", "WAITER", "CASHIER", "MANAGER", "ADMIN"];

// STAFF signs in, reads their own schedule and what their job functions open, and nothing of the POS.
export const ROLE_LABELS: Record<Role, string> = {
  STAFF: "Staff (no POS)",
  WAITER: "Waiter",
  CASHIER: "Cashier",
  MANAGER: "Manager",
  ADMIN: "Admin",
};

// The role lists and the users list have always shown the role's own name (the staff manual quotes it); only the one
// that does not explain itself is worded.
export function roleOption(role: Role): string {
  return role === "STAFF" ? ROLE_LABELS.STAFF : role;
}

// Job functions in words. A function is what a person does here, beside their role (lib/session.ts).
export const JOB_FUNCTIONS: readonly JobFunction[] = ["ENGINEER", "HOUSEKEEPER", "THERAPIST", "HR"];
export const JOB_FUNCTION_LABELS: Record<JobFunction, string> = {
  ENGINEER: "Engineer",
  HOUSEKEEPER: "Housekeeper",
  THERAPIST: "Spa therapist",
  HR: "HR director",
};
