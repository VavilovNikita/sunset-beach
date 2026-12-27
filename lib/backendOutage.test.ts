import { describe, expect, it } from "vitest";
import { BackendUnavailableError, sessionFrom } from "@/lib/backendOutage";

const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

describe("sessionFrom", () => {
  it("is the session the backend confirmed", async () => {
    await expect(sessionFrom(answer(200, { id: "u1" }))).resolves.toEqual({ id: "u1" });
  });

  it("is no session only when the backend refuses the token", async () => {
    await expect(sessionFrom(answer(401))).resolves.toBeNull();
    await expect(sessionFrom(answer(403))).resolves.toBeNull();
  });

  it("is an outage, not a signed-out user, when the backend could not look", async () => {
    // The backend is up, its database is restarting: signing people out here lost everybody's session.
    await expect(sessionFrom(answer(500))).rejects.toBeInstanceOf(BackendUnavailableError);
  });
});
