"use client";

import { useState } from "react";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import { requestJson } from "@/lib/requestJson";

// "Sign out on all devices", beside the ordinary Sign out (which ends the session of this browser only and stays the
// everyday one - the shared floor phone uses it all day). The server makes every token the person holds stop working,
// this one included; the cookie is cleared only once it has said so, so a failure leaves them signed in and told.
export default function SignOutEverywhereButton({ audience, className }: { audience: "staff" | "guest"; className: string }) {
  const [open, setOpen] = useState(false);

  async function signOut(): Promise<string | null> {
    const url = audience === "staff" ? "/api/session/sign-out-everywhere" : "/api/guest-session/sign-out-everywhere";
    const result = await requestJson(url, { method: "POST" }, "Could not sign out on all devices.");
    return result.ok ? null : `${result.error} You are still signed in.`;
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        Sign out on all devices
      </button>
      {open && (
        <ConfirmActionDialog
          eyebrow="Sign out on all devices"
          title="Sign out everywhere you are signed in?"
          confirmLabel="Sign out on all devices"
          busyLabel="Signing out…"
          action={signOut}
          // A full load, not router.push: nothing the router kept of the signed-in pages survives it, and the dialog's own
          // history entry is replaced instead of being given back while the push is on its way.
          onDone={() => window.location.replace(audience === "staff" ? "/login" : "/guest/login")}
          onBack={() => setOpen(false)}
        >
          <p className="text-sm text-cream/60">
            Every phone and computer where you are signed in, this one included, will ask for your password again. Use it if a device was lost or you
            forgot to sign out somewhere.
          </p>
        </ConfirmActionDialog>
      )}
    </>
  );
}
