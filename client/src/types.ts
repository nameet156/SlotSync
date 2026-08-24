// Shared types matching the API response shapes
export interface Service {
  _id: string;
  name: string;
  description?: string;
  durationMinutes: number;
  price: number;
  currency: string;
  color?: string;
}

export interface UserProfile {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface StaffMember {
  _id: string;
  userId: string | UserProfile;
  serviceIds: string[];
  bio?: string;
}

export interface Slot {
  slotStartUTC: string;
  slotEndUTC: string;
}

export interface BookingResult {
  _id: string;
  customerName: string;
  customerEmail: string;
  slotStartUTC: string;
  slotEndUTC: string;
  status: string;
}

// Format price from cents to display string
export function formatPrice(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

// Format a UTC ISO string to local display time
export function formatSlotTime(utcIso: string): string {
  const d = new Date(utcIso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatSlotDate(utcIso: string): string {
  const d = new Date(utcIso);
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
