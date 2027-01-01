// The booking number a guest and the desk both read: the last eight characters of the booking's id. The bookings search
// finds it, with or without the "#".
export function bookingNumber(id: string): string {
  return `#${id.slice(-8)}`;
}
