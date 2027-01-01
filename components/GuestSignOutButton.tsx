"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import SignOutEverywhereButton from "@/components/SignOutEverywhereButton";
import { requestJson } from "@/lib/requestJson";

export default function GuestSignOutButton() {
  const router = useRouter();

  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setError(null);
    const result = await requestJson("/api/guest-session/logout", { method: "POST" }, "Could not sign out.");
    if (!result.ok) {
      setError(`${result.error} You are still signed in.`);
      return;
    }
    router.push("/guest/login");
    router.refresh();
  }

  return (
    <span className="text-right">
      <button onClick={handleSignOut} className="block ml-auto min-h-11 text-sm text-cream/50 hover:text-cream transition-colors">
        Sign out
      </button>
      <SignOutEverywhereButton audience="guest" className="block ml-auto min-h-11 text-right text-xs text-cream/40 hover:text-cream transition-colors" />
      {error && <span role="alert" className="block text-xs text-coral mt-1">{error}</span>}
    </span>
  );
}
