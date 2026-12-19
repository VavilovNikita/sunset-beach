// Shared client-side calls for the spa module - GET /spa-appointments (the day's grid),
// GET /spa-appointments/therapists (the narrower therapist picker - see that endpoint's own
// backend doc for why it isn't just GET /users), POST /spa-appointments, and
// PATCH /spa-appointments/{id}/status. Same ok/error result shape as every other admin write
// client (see lib/adminFetch.ts).
import { adminRequest, adminJsonInit } from "@/lib/adminFetch";
import type {
  SpaAppointment,
  SpaAppointmentCreateInput,
  SpaAppointmentResult,
  SpaAppointmentScheduleInput,
  SpaAppointmentStatusUpdateInput,
  SpaAppointmentTreatmentCreateInput,
  SwapSpaAppointmentTableInput,
} from "@/lib/posTypes";

type CreateSpaAppointmentResult = { ok: true; result: SpaAppointmentResult } | { ok: false; error: string };
type UpdateSpaAppointmentStatusResult = { ok: true; appointment: SpaAppointment } | { ok: false; error: string };
// status carried alongside the error so a caller can tell a 409 (room/therapist conflict - the
// drag's own loser case) apart from any other failure without re-parsing the message text.
type UpdateSpaAppointmentScheduleResult =
  | { ok: true; appointment: SpaAppointment }
  | { ok: false; error: string; status: number };

export async function createSpaAppointment(input: SpaAppointmentCreateInput): Promise<CreateSpaAppointmentResult> {
  const result = await adminRequest<SpaAppointmentResult>("/spa-appointments", adminJsonInit("POST", input), "Could not book this appointment.");
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, result: result.data };
}

export async function updateSpaAppointmentStatus(id: string, input: SpaAppointmentStatusUpdateInput): Promise<UpdateSpaAppointmentStatusResult> {
  const result = await adminRequest<SpaAppointment>(`/spa-appointments/${id}/status`, adminJsonInit("PATCH", input), "Could not update this appointment.");
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, appointment: result.data };
}

export async function updateSpaAppointmentSchedule(
  id: string,
  input: SpaAppointmentScheduleInput
): Promise<UpdateSpaAppointmentScheduleResult> {
  const result = await adminRequest<SpaAppointment>(`/spa-appointments/${id}/schedule`, adminJsonInit("PATCH", input), "Could not move this appointment.");
  if (!result.ok) return { ok: false, error: result.error, status: result.status };
  return { ok: true, appointment: result.data };
}

// status carried alongside the error so a caller can tell a genuine table conflict (409 - a
// third appointment already on the target table) apart from any other failure, same reasoning as
// UpdateSpaAppointmentScheduleResult above.
type SwapSpaAppointmentTableResult = { ok: true; appointment: SpaAppointment } | { ok: false; error: string; status: number };

export async function swapSpaAppointmentTable(id: string, input: SwapSpaAppointmentTableInput): Promise<SwapSpaAppointmentTableResult> {
  const result = await adminRequest<SpaAppointment>(`/spa-appointments/${id}/swap-table`, adminJsonInit("POST", input), "Could not swap tables.");
  if (!result.ok) return { ok: false, error: result.error, status: result.status };
  return { ok: true, appointment: result.data };
}

// status carried alongside the error so a caller can tell a 409 (adding this treatment would
// overlap the next appointment) apart from any other failure without re-parsing the message text -
// same reasoning as UpdateSpaAppointmentScheduleResult above.
type AddSpaAppointmentTreatmentResult = { ok: true; appointment: SpaAppointment } | { ok: false; error: string; status: number };
type RemoveSpaAppointmentTreatmentResult = { ok: true; appointment: SpaAppointment } | { ok: false; error: string };

export async function addSpaAppointmentTreatment(
  appointmentId: string,
  input: SpaAppointmentTreatmentCreateInput
): Promise<AddSpaAppointmentTreatmentResult> {
  const result = await adminRequest<SpaAppointment>(
    `/spa-appointments/${appointmentId}/treatments`,
    adminJsonInit("POST", input),
    "Could not add this treatment."
  );
  if (!result.ok) return { ok: false, error: result.error, status: result.status };
  return { ok: true, appointment: result.data };
}

export async function removeSpaAppointmentTreatment(appointmentId: string, treatmentId: string): Promise<RemoveSpaAppointmentTreatmentResult> {
  const result = await adminRequest<SpaAppointment>(
    `/spa-appointments/${appointmentId}/treatments/${treatmentId}`,
    { method: "DELETE" },
    "Could not remove this treatment."
  );
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, appointment: result.data };
}

type BillMissingSpaTreatmentsResult = { ok: true; appointment: SpaAppointment } | { ok: false; error: string };

// POST /spa-appointments/{id}/bill-missing-treatments - adds exactly the treatments the linked
// order doesn't carry to that same order, in one action (live menu prices, like any POS line).
export async function billMissingSpaTreatments(appointmentId: string): Promise<BillMissingSpaTreatmentsResult> {
  const result = await adminRequest<SpaAppointment>(
    `/spa-appointments/${appointmentId}/bill-missing-treatments`,
    adminJsonInit("POST"),
    "Could not add the missing treatments to the order."
  );
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, appointment: result.data };
}
