"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateUserFunctions } from "@/lib/userFunctionsClient";
import { JOB_FUNCTIONS, JOB_FUNCTION_LABELS } from "@/lib/roles";
import type { JobFunction } from "@/lib/types";


// Job functions are a second, independent axis from role (see lib/session.ts's JobFunction) — no
// "disabled" prop for the caller's own row the way UserRoleSelect/UserActiveToggle take one: the
// backend places no self-change restriction here, since a function can't lock anyone out of
// anything the way losing your own ADMIN role or disabling your own account could.
export default function UserFunctionsSelect({ userId, currentFunctions }: { userId: string; currentFunctions: JobFunction[] }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Which function's toggle the error belongs to: a refused HR ("already assigned to ...") is said beside that toggle.
  const [errorFn, setErrorFn] = useState<JobFunction | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  async function toggle(fn: JobFunction, checked: boolean) {
    const next = checked ? [...currentFunctions, fn] : currentFunctions.filter((f) => f !== fn);
    setSaving(true);
    setError(null);
    setErrorFn(null);
    setWarning(null);

    const result = await updateUserFunctions(userId, next);

    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      setErrorFn(fn);
      return;
    }
    // Removing THERAPIST from someone with future spa appointments still assigned to them warns
    // rather than blocks - see UserService#futureBookedAppointmentWarning on the backend.
    if (result.warning) setWarning(result.warning);
    router.refresh();
  }

  return (
    <span className="flex flex-col gap-1">
      <span className="flex flex-wrap gap-3">
        {JOB_FUNCTIONS.map((fn) => (
          <span key={fn} className="flex flex-col gap-0.5">
            <label className="flex items-center gap-1.5 text-xs text-cream/70">
              <input
                type="checkbox"
                checked={currentFunctions.includes(fn)}
                disabled={saving}
                onChange={(e) => toggle(fn, e.target.checked)}
                className="accent-coral"
              />
              {JOB_FUNCTION_LABELS[fn]}
            </label>
            {error && errorFn === fn && <span className="text-xs text-coral max-w-[16rem]">{error}</span>}
          </span>
        ))}
      </span>
      {warning && <span className="text-xs text-amber-400">{warning}</span>}
    </span>
  );
}
