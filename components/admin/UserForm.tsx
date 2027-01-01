"use client";

import { useState } from "react";
import UnsavedEditsGuard from "@/components/admin/UnsavedEditsGuard";
import { useRouter } from "next/navigation";
import type { JobFunction, Role, StaffArea, UserCreateInput } from "@/lib/types";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";
import { JOB_FUNCTIONS, JOB_FUNCTION_LABELS, ROLES, roleOption } from "@/lib/roles";
import { STAFF_AREAS, STAFF_AREA_LABELS } from "@/lib/rosterGrid";

export default function UserForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [fullName, setFullName] = useState("");
  // Most staff being entered by hand (cooks, housekeepers) never sign in - they exist so the
  // roster/attendance/pay-rate records have someone to point at. Login is opt-in, not the
  // default, and the two fields travel together - see UserCreateInput's own comment.
  const [canLogIn, setCanLogIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<Role>("WAITER");
  const [staffArea, setStaffArea] = useState<StaffArea | "">("");
  const [functions, setFunctions] = useState<JobFunction[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const input: UserCreateInput = canLogIn ? { name, email, password, role } : { name, role };
    if (fullName.trim()) input.fullName = fullName.trim();
    if (staffArea) input.staffArea = staffArea;
    if (functions.length > 0) input.functions = functions;

    const result = await adminRequest("/users", adminJsonInit("POST", input), "Something went wrong.");
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    router.push("/admin/users");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
      <UnsavedEditsGuard dirty={[name, fullName, email, password].some((v) => v !== "")} />
      <div>
        <label htmlFor="user-form-name" className="eyebrow text-cream/60 block mb-1">Name</label>
        <input
          id="user-form-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream focus:outline-none focus:border-coral"
        />
      </div>

      <div>
        <label htmlFor="user-form-full-name" className="eyebrow text-cream/60 block mb-1">
          Full name <span className="normal-case text-cream/40">(optional)</span>
        </label>
        <input
          id="user-form-full-name"
          type="text"
          maxLength={200}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream focus:outline-none focus:border-coral"
        />
      </div>

      <label className="flex items-center gap-2 text-sm text-cream/70">
        <input type="checkbox" checked={canLogIn} onChange={(e) => setCanLogIn(e.target.checked)} className="accent-coral" />
        Can sign in
      </label>
      {!canLogIn && (
        <p className="text-xs text-cream/40 -mt-2">
          No email or password - this person exists in the roster but can&rsquo;t authenticate. Login can be added later
          from the users list.
        </p>
      )}

      {canLogIn && (
        <>
          <div>
            <label htmlFor="user-form-email" className="eyebrow text-cream/60 block mb-1">Email</label>
            <input
              id="user-form-email"
              type="email"
              name="new-user-email"
              autoComplete="off"
              required={canLogIn}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream focus:outline-none focus:border-coral"
            />
          </div>
          <div>
            <label htmlFor="user-form-temporary-password" className="eyebrow text-cream/60 block mb-1">Temporary password</label>
            <div className="flex items-center gap-3">
              <input
                id="user-form-temporary-password"
                type={showPassword ? "text" : "password"}
                name="new-user-password"
                autoComplete="new-password"
                required={canLogIn}
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream focus:outline-none focus:border-coral"
              />
              <button type="button" onClick={() => setShowPassword((v) => !v)} className="text-xs text-sea hover:text-coral shrink-0">
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>
        </>
      )}

      <div>
        <label htmlFor="user-form-role" className="eyebrow text-cream/60 block mb-1">Role</label>
        <select
          id="user-form-role"
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
          className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {roleOption(r)}
            </option>
          ))}
        </select>
        {role === "STAFF" && (
          <p className="text-xs text-cream/40 mt-1">
            Sees their own schedule and the pages their functions open. No tables, orders, menu or print queue.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="user-form-area" className="eyebrow text-cream/60 block mb-1">Department</label>
        <select
          id="user-form-area"
          value={staffArea}
          onChange={(e) => setStaffArea(e.target.value as StaffArea | "")}
          className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
        >
          <option value="">No area set</option>
          {STAFF_AREAS.map((area) => (
            <option key={area} value={area}>
              {STAFF_AREA_LABELS[area]}
            </option>
          ))}
        </select>
        <p className="text-xs text-cream/40 mt-1">Where the person stands on the roster.</p>
      </div>

      <fieldset>
        <legend className="eyebrow text-cream/60 mb-1">
          Functions <span className="normal-case text-cream/40">(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {JOB_FUNCTIONS.map((fn) => (
            <label key={fn} className="flex items-center gap-2 text-sm text-cream/70">
              <input
                type="checkbox"
                checked={functions.includes(fn)}
                onChange={(e) => setFunctions((current) => (e.target.checked ? [...current, fn] : current.filter((f) => f !== fn)))}
                className="accent-coral"
              />
              {JOB_FUNCTION_LABELS[fn]}
            </label>
          ))}
        </div>
      </fieldset>

      {error && <p className="text-sm text-coral">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-6 py-2.5 text-sm font-medium disabled:opacity-60"
      >
        {submitting ? "Creating…" : "Create user"}
      </button>
    </form>
  );
}
