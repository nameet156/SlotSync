import { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  GlassCard, SectionHeading, Skeleton, Btn, Field,
} from './components';
import {
  formatPrice, formatDuration, formatSlotTime, formatSlotDate,
  type Service, type StaffMember, type Slot, type BookingResult,
} from './types';

// ─── Constants ────────────────────────────────────────────────────────────────
const TENANT_SLUG = import.meta.env.VITE_TENANT_SLUG ?? 'glamour-cuts';
const API = '/api';
const HEADERS = { 'Content-Type': 'application/json', 'X-Tenant-Slug': TENANT_SLUG };

// ─── Step slide variants ──────────────────────────────────────────────────────
const slideVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? 80 : -80, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -80 : 80, opacity: 0 }),
};

const transition = { type: 'spring' as const, stiffness: 380, damping: 36 };

// ─── Helper functions ─────────────────────────────────────────────────────────
function getStaffName(member: StaffMember): string {
  if (typeof member.userId === 'object' && member.userId?.firstName) {
    return `${member.userId.firstName} ${member.userId.lastName}`.trim();
  }
  return 'Stylist';
}

function getStaffInitials(member: StaffMember, index: number): string {
  if (typeof member.userId === 'object' && member.userId?.firstName) {
    const f = member.userId.firstName[0] || '';
    const l = member.userId.lastName?.[0] || '';
    return `${f}${l}`.toUpperCase();
  }
  const fallback = ['SM', 'ST', 'SP', 'SR'];
  return fallback[index % fallback.length];
}

// ─── Step components ──────────────────────────────────────────────────────────

/** Step 1: pick a service */
function ServiceStep({
  services, loading, selected, onSelect,
}: {
  services: Service[]; loading: boolean; selected: Service | null; onSelect: (s: Service) => void;
}) {
  const iconMap: Record<string, string> = {
    cut: '✂️', haircut: '✂️', style: '💇', color: '🎨', balayage: '✨',
    massage: '💆', beard: '🧔', fade: '💈', conditioning: '💧',
    consultation: '📋', lesson: '📚', session: '🎯',
  };
  function icon(name: string) {
    const key = Object.keys(iconMap).find(k => name.toLowerCase().includes(k));
    return key ? iconMap[key] : '🗓️';
  }

  return (
    <>
      <SectionHeading sub="Select a service to continue">Choose your service</SectionHeading>
      {loading ? (
        <Skeleton rows={3} />
      ) : services.length === 0 ? (
        <div className="text-center py-12 text-slate-500 text-sm">
          <span className="text-2xl mb-2 block">✂️</span>
          No services available for this salon yet.
        </div>
      ) : (
        <motion.div
          className="grid gap-3"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }}
          initial="hidden"
          animate="show"
        >
          {services.map((svc) => (
            <motion.div
              key={svc._id}
              variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } }}
              transition={transition}
            >
              <GlassCard onClick={() => onSelect(svc)} selected={selected?._id === svc._id}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{icon(svc.name)}</span>
                    <div>
                      <p className="font-semibold text-white text-sm">{svc.name}</p>
                      {svc.description && (
                        <p className="text-xs text-slate-400 mt-0.5">{svc.description}</p>
                      )}
                      <p className="text-xs text-slate-500 mt-1">{formatDuration(svc.durationMinutes)}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-indigo-300 text-base">
                      {formatPrice(svc.price, svc.currency)}
                    </p>
                    {selected?._id === svc._id && (
                      <motion.p
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="text-xs text-indigo-400 mt-1"
                      >
                        ✓ Selected
                      </motion.p>
                    )}
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          ))}
        </motion.div>
      )}
    </>
  );
}

/** Step 2: pick a staff member */
function StaffStep({
  staff, loading, service, selected, onSelect,
}: {
  staff: StaffMember[]; loading: boolean; service: Service | null;
  selected: StaffMember | null; onSelect: (s: StaffMember) => void;
}) {
  const filteredStaff = staff.filter(
    (s) => !service || s.serviceIds.includes(service._id),
  );

  const colors = [
    'from-indigo-500 to-violet-500',
    'from-pink-500 to-rose-500',
    'from-emerald-500 to-teal-500',
    'from-amber-500 to-orange-500',
  ];

  return (
    <>
      <SectionHeading sub="Who would you like to book with?">Choose your stylist</SectionHeading>
      {loading ? (
        <Skeleton rows={2} />
      ) : filteredStaff.length === 0 ? (
        <p className="text-slate-500 text-sm">No staff available for this service.</p>
      ) : (
        <motion.div
          className="grid gap-3"
          variants={{ show: { transition: { staggerChildren: 0.08 } } }}
          initial="hidden"
          animate="show"
        >
          {filteredStaff.map((member, i) => (
            <motion.div
              key={member._id}
              variants={{ hidden: { opacity: 0, x: -20 }, show: { opacity: 1, x: 0 } }}
              transition={transition}
            >
              <GlassCard onClick={() => onSelect(member)} selected={selected?._id === member._id}>
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-full bg-gradient-to-br ${colors[i % colors.length]} flex items-center justify-center text-white font-bold text-sm shrink-0`}>
                    {getStaffInitials(member, i)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-white text-sm">{getStaffName(member)}</p>
                    {member.bio && (
                      <p className="text-xs text-slate-400 mt-0.5 truncate">{member.bio}</p>
                    )}
                    <p className="text-xs text-slate-500 mt-1">
                      {member.serviceIds.length} service{member.serviceIds.length !== 1 ? 's' : ''} offered
                    </p>
                  </div>
                  {selected?._id === member._id && (
                    <motion.div
                      initial={{ scale: 0 }} animate={{ scale: 1 }}
                      className="ml-auto w-6 h-6 rounded-full bg-indigo-500 flex items-center justify-center shrink-0"
                    >
                      <span className="text-white text-xs">✓</span>
                    </motion.div>
                  )}
                </div>
              </GlassCard>
            </motion.div>
          ))}
        </motion.div>
      )}
    </>
  );
}

/** Step 3: pick date and slot */
function SlotStep({
  staffMember, service, selectedSlot, onSelect,
}: {
  staffMember: StaffMember | null; service: Service | null;
  selectedSlot: Slot | null; onSelect: (s: Slot) => void;
}) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>('');

  const toDateStr = (d: Date) => d.toISOString().split('T')[0];

  const today = new Date();
  const dateOptions = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i + 1);
    return d;
  });

  const fetchSlots = useCallback(async (date: string) => {
    if (!staffMember || !service) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${API}/bookings/slots?staffMemberId=${staffMember._id}&serviceId=${service._id}&from=${date}&to=${date}`,
        { headers: HEADERS },
      );
      const json = await res.json();
      setSlots(json.data?.slots ?? []);
    } catch {
      setSlots([]);
    } finally {
      setLoading(false);
    }
  }, [staffMember, service]);

  useEffect(() => {
    const initialDate = toDateStr(dateOptions[0]);
    setSelectedDate(initialDate);
    fetchSlots(initialDate);
  }, []);  // eslint-disable-line

  const slotsByDay = slots.reduce<Record<string, Slot[]>>((acc, s) => {
    const d = s.slotStartUTC.split('T')[0];
    (acc[d] = acc[d] || []).push(s);
    return acc;
  }, {});

  return (
    <>
      <SectionHeading sub="Pick a date and available time">Choose your time</SectionHeading>

      {/* Date pills */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-6 scrollbar-none">
        {dateOptions.map((d) => {
          const str = toDateStr(d);
          const isSelected = str === selectedDate;
          return (
            <motion.button
              key={str}
              onClick={() => { setSelectedDate(str); fetchSlots(str); }}
              whileTap={{ scale: 0.95 }}
              className={`shrink-0 px-4 py-2.5 rounded-xl text-xs font-medium transition-all duration-150 ${
                isSelected
                  ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-900/50'
                  : 'bg-white/5 text-slate-400 border border-white/8 hover:bg-white/8'
              }`}
            >
              <div>{d.toLocaleDateString([], { weekday: 'short' })}</div>
              <div className="font-bold">{d.getDate()}</div>
            </motion.button>
          );
        })}
      </div>

      {/* Slot grid */}
      {loading ? (
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="h-12 rounded-xl bg-white/5 animate-pulse"
              style={{ animationDelay: `${i * 50}ms` }} />
          ))}
        </div>
      ) : (slotsByDay[selectedDate] ?? []).length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="text-center py-12 text-slate-500 text-sm"
        >
          <span className="text-2xl mb-2 block">📅</span>
          No available slots on this day
        </motion.div>
      ) : (
        <motion.div
          className="grid grid-cols-3 gap-2"
          variants={{ show: { transition: { staggerChildren: 0.03 } } }}
          initial="hidden"
          animate="show"
        >
          {(slotsByDay[selectedDate] ?? []).map((slot) => (
            <motion.button
              key={slot.slotStartUTC}
              variants={{ hidden: { opacity: 0, scale: 0.85 }, show: { opacity: 1, scale: 1 } }}
              transition={transition}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => onSelect(slot)}
              className={`py-3 rounded-xl text-sm font-medium transition-all duration-150 ${
                selectedSlot?.slotStartUTC === slot.slotStartUTC
                  ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-900/40'
                  : 'bg-white/5 text-slate-300 border border-white/8 hover:border-indigo-500/40 hover:bg-indigo-950/30'
              }`}
            >
              {formatSlotTime(slot.slotStartUTC)}
            </motion.button>
          ))}
        </motion.div>
      )}
    </>
  );
}

/** Step 4: customer details form */
function DetailsStep({
  form, onChange,
}: {
  form: { name: string; email: string; phone: string; notes: string };
  onChange: (key: string, value: string) => void;
}) {
  return (
    <>
      <SectionHeading sub="Almost there — tell us how to reach you">Your details</SectionHeading>
      <div className="grid gap-4">
        <Field label="Full name" name="name" value={form.name}
          onChange={(v) => onChange('name', v)} placeholder="Jane Smith" required />
        <Field label="Email address" name="email" type="email" value={form.email}
          onChange={(v) => onChange('email', v)} placeholder="jane@example.com" required />
        <Field label="Phone number" name="phone" type="tel" value={form.phone}
          onChange={(v) => onChange('phone', v)} placeholder="+1 555 000 0000" />
        <Field label="Notes for your stylist" name="notes" value={form.notes}
          onChange={(v) => onChange('notes', v)} placeholder="Any preferences or special requests…" />
      </div>
    </>
  );
}

/** Step 5: success confirmation */
function ConfirmationStep({ booking, service, slot, staffMember }: {
  booking: BookingResult; service: Service | null; slot: Slot | null; staffMember: StaffMember | null;
}) {
  return (
    <div className="text-center py-4">
      {/* Animated checkmark */}
      <motion.div
        initial={{ scale: 0, rotate: -180 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.1 }}
        className="w-20 h-20 rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-emerald-900/40"
      >
        <motion.svg
          width="36" height="36" viewBox="0 0 36 36" fill="none"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
          transition={{ duration: 0.5, delay: 0.4 }}
        >
          <motion.path
            d="M8 18L15 25L28 11"
            stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.5, delay: 0.5 }}
          />
        </motion.svg>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <h2 className="text-2xl font-bold text-white mb-1">You're booked!</h2>
        <p className="text-slate-400 text-sm mb-8">
          Confirmation sent to <span className="text-indigo-300">{booking.customerEmail}</span>
        </p>

        <GlassCard className="text-left">
          <div className="grid gap-3">
            {service && (
              <div className="flex justify-between">
                <span className="text-slate-400 text-sm">Service</span>
                <span className="text-white text-sm font-medium">{service.name}</span>
              </div>
            )}
            {staffMember && (
              <div className="flex justify-between">
                <span className="text-slate-400 text-sm">Stylist</span>
                <span className="text-white text-sm font-medium">{getStaffName(staffMember)}</span>
              </div>
            )}
            {slot && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-400 text-sm">Date</span>
                  <span className="text-white text-sm font-medium">{formatSlotDate(slot.slotStartUTC)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 text-sm">Time</span>
                  <span className="text-white text-sm font-medium">
                    {formatSlotTime(slot.slotStartUTC)} – {formatSlotTime(slot.slotEndUTC)}
                  </span>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <span className="text-slate-400 text-sm">Booking ID</span>
              <span className="text-slate-500 text-xs font-mono">{booking._id.slice(-8)}</span>
            </div>
          </div>
        </GlassCard>
      </motion.div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);

  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [staffLoading, setStaffLoading] = useState(true);

  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', notes: '' });
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState<BookingResult | null>(null);
  const [error, setError] = useState('');

  // Fetch services and staff on mount
  useEffect(() => {
    fetch(`${API}/services`, { headers: HEADERS })
      .then((r) => r.json())
      .then((j) => {
        if (j.data?.services) {
          setServices(j.data.services);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch services:', err);
      })
      .finally(() => setServicesLoading(false));

    fetch(`${API}/staff`, { headers: HEADERS })
      .then((r) => r.json())
      .then((j) => {
        if (j.data?.staffMembers) {
          setStaff(j.data.staffMembers);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch staff:', err);
      })
      .finally(() => setStaffLoading(false));
  }, []);

  const goTo = (next: number) => {
    setDir(next > step ? 1 : -1);
    setStep(next);
  };

  const handleSubmit = async () => {
    if (!selectedService || !selectedStaff || !selectedSlot) return;
    if (!form.name || !form.email) { setError('Name and email are required'); return; }
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/bookings`, {
        method: 'POST',
        headers: HEADERS,
        body: JSON.stringify({
          serviceId: selectedService._id,
          staffMemberId: selectedStaff._id,
          slotStartUTC: selectedSlot.slotStartUTC,
          customerName: form.name,
          customerEmail: form.email,
          customerPhone: form.phone || undefined,
          notes: form.notes || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? 'Booking failed. Please try another slot.');
        return;
      }
      setBooking(json.data.booking);
      goTo(4);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const canNext = [
    !!selectedService,
    !!selectedStaff,
    !!selectedSlot,
    !!(form.name && form.email),
    true,
  ][step];

  const stepLabels = ['Service', 'Stylist', 'Time', 'Details', 'Done'];

  return (
    <div className="min-h-screen flex flex-col">
      {/* ── Hero header ─────────────────────────────────────────────────────── */}
      <header className="relative overflow-hidden">
        {/* Background gradient blobs */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl" />
          <div className="absolute top-0 right-1/4 w-80 h-80 bg-violet-600/10 rounded-full blur-3xl" />
        </div>
        <div className="relative max-w-lg mx-auto px-5 pt-14 pb-10 text-center">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          >
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium mb-5">
              ✦ Online Booking
            </span>
            <h1 className="text-4xl font-bold tracking-tight text-white mb-2">
              Book your{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-violet-400">
                appointment
              </span>
            </h1>
            <p className="text-slate-400 text-sm">
              {selectedService
                ? `${selectedService.name} · ${formatDuration(selectedService.durationMinutes)} · ${formatPrice(selectedService.price, selectedService.currency)}`
                : 'Select a service to get started'}
            </p>
          </motion.div>

          {/* Step tabs */}
          {step < 4 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="flex gap-1 justify-center mt-8"
            >
              {stepLabels.slice(0, 4).map((label, i) => (
                <div
                  key={label}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-all duration-300 ${
                    i === step
                      ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                      : i < step
                      ? 'text-slate-500'
                      : 'text-slate-600'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    i < step ? 'bg-indigo-600 text-white' : i === step ? 'bg-indigo-500/30 text-indigo-300' : 'bg-white/5 text-slate-600'
                  }`}>
                    {i < step ? '✓' : i + 1}
                  </span>
                  {label}
                </div>
              ))}
            </motion.div>
          )}
        </div>
      </header>

      {/* ── Step content ─────────────────────────────────────────────────────── */}
      <main className="flex-1 max-w-lg mx-auto w-full px-5 pb-10">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={step}
            custom={dir}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={transition}
          >
            {step === 0 && (
              <ServiceStep
                services={services}
                loading={servicesLoading}
                selected={selectedService}
                onSelect={setSelectedService}
              />
            )}
            {step === 1 && (
              <StaffStep
                staff={staff}
                loading={staffLoading}
                service={selectedService}
                selected={selectedStaff}
                onSelect={setSelectedStaff}
              />
            )}
            {step === 2 && (
              <SlotStep
                staffMember={selectedStaff}
                service={selectedService}
                selectedSlot={selectedSlot}
                onSelect={setSelectedSlot}
              />
            )}
            {step === 3 && (
              <DetailsStep
                form={form}
                onChange={(k, v) => setForm((f) => ({ ...f, [k]: v }))}
              />
            )}
            {step === 4 && booking && (
              <ConfirmationStep
                booking={booking}
                service={selectedService}
                slot={selectedSlot}
                staffMember={selectedStaff}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* ── Error banner ── */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="mt-4 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-sm"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Navigation ── */}
        {step < 4 && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="flex justify-between items-center mt-8 pt-6 border-t border-white/6"
          >
            <Btn
              variant="ghost"
              onClick={() => goTo(step - 1)}
              disabled={step === 0}
            >
              ← Back
            </Btn>

            {step < 3 ? (
              <Btn onClick={() => goTo(step + 1)} disabled={!canNext}>
                Continue →
              </Btn>
            ) : (
              <Btn onClick={handleSubmit} loading={submitting} disabled={!canNext}>
                Confirm Booking
              </Btn>
            )}
          </motion.div>
        )}

        {/* ── Book again button on success ── */}
        {step === 4 && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}
            className="mt-8 text-center"
          >
            <Btn
              variant="ghost"
              onClick={() => {
                setStep(0); setDir(-1); setSelectedService(null);
                setSelectedStaff(null); setSelectedSlot(null);
                setForm({ name: '', email: '', phone: '', notes: '' });
                setBooking(null);
              }}
            >
              Book another appointment
            </Btn>
          </motion.div>
        )}
      </main>
    </div>
  );
}
