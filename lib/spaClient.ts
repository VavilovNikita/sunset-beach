// Shared client-side calls for the spa module - GET /spa-appointments (the day's grid),
// GET /spa-appointments/therapists (the narrower therapist picker - see that endpoint's own
// backend doc for why it isn't just GET /users), POST /spa-appointments, and
// PATCH /spa-appointments/{id}/status. Same ok/error result shape as every other admin write
// client (see lib/adminFetch.ts).
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type {
  SpaAppointment,
  SpaAppointmentCreateInput,
  SpaAppointmentResult,
  SpaAppointmentScheduleInput,
  SpaAppointmentStatusUpdateInput,
  SpaAppointmentTreatmentCreateInput,
  SwapSpaAppointmentTableInput,
} from "@/lib/posTypes";

export async function createSpaAppointment(input: SpaAppointmentCreateInput): Promise<AdminResult<SpaAppointmentResult>> {
  return adminRequest<SpaAppointmentResult>("/spa-appointments", adminJsonInit("POST", input), "Could not book this appointment.");
}

export async function updateSpaAppointmentStatus(id: string, input: SpaAppointmentStatusUpdateInput): Promise<AdminResult<SpaAppointment>> {
  return adminRequest<SpaAppointment>(`/spa-appointments/${id}/status`, adminJsonInit("PATCH", input), "Could not update this appointment.");
}

export async function updateSpaAppointmentSchedule(
  id: string,
  input: SpaAppointmentScheduleInput
): Promise<AdminResult<SpaAppointment>> {
  return adminRequest<SpaAppointment>(`/spa-appointments/${id}/schedule`, adminJsonInit("PATCH", input), "Could not move this appointment.");
}

export async function swapSpaAppointmentTable(id: string, input: SwapSpaAppointmentTableInput): Promise<AdminResult<SpaAppointment>> {
  return adminRequest<SpaAppointment>(`/spa-appointments/${id}/swap-table`, adminJsonInit("POST", input), "Could not swap tables.");
}

export async function addSpaAppointmentTreatment(
  appointmentId: string,
  input: SpaAppointmentTreatmentCreateInput
): Promise<AdminResult<SpaAppointment>> {
  return adminRequest<SpaAppointment>(
    `/spa-appointments/${appointmentId}/treatments`,
    adminJsonInit("POST", input),
    "Could not add this treatment."
  );
}

export async function removeSpaAppointmentTreatment(appointmentId: string, treatmentId: string): Promise<AdminResult<SpaAppointment>> {
  return adminRequest<SpaAppointment>(
    `/spa-appointments/${appointmentId}/treatments/${treatmentId}`,
    { method: "DELETE" },
    "Could not remove this treatment."
  );
}

// POST /spa-appointments/{id}/bill-missing-treatments - adds exactly the treatments the linked
// order doesn't carry to that same order, in one action (live menu prices, like any POS line).
export async function billMissingSpaTreatments(appointmentId: string): Promise<AdminResult<SpaAppointment>> {
  return adminRequest<SpaAppointment>(
    `/spa-appointments/${appointmentId}/bill-missing-treatments`,
    adminJsonInit("POST"),
    "Could not add the missing treatments to the order."
  );
}
