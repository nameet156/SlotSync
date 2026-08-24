import { sendEmail } from '../lib/email.js';
import type { IBooking } from '../models/booking.model.js';
import type { IService } from '../models/service.model.js';
import { formatDuration } from '../utils/format.js';

/**
 * Formats a UTC Date to a human-readable local time string.
 * Used in email templates — intentionally simple, no timezone conversion
 * (we display UTC and note the timezone, which is the safest default).
 */
function fmtDate(d: Date): string {
  return d.toUTCString().replace(' GMT', ' UTC');
}

function fmtPrice(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

// ─── Email templates ──────────────────────────────────────────────────────────

function bookingConfirmationHtml(
  booking: IBooking,
  service: IService,
): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;padding:32px">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:40px;border:1px solid #e2e8f0">
    <div style="text-align:center;margin-bottom:32px">
      <div style="width:56px;height:56px;background:linear-gradient(135deg,#6366f1,#8b5cf6);border-radius:50%;margin:0 auto 16px;display:flex;align-items:center;justify-content:center">
        <span style="color:white;font-size:24px">✓</span>
      </div>
      <h1 style="margin:0;color:#1e293b;font-size:22px">Booking Confirmed!</h1>
      <p style="color:#64748b;margin:8px 0 0">You're all set, ${booking.customerName.split(' ')[0]}.</p>
    </div>

    <table style="width:100%;border-collapse:collapse">
      <tr style="border-bottom:1px solid #f1f5f9">
        <td style="padding:12px 0;color:#64748b;font-size:14px">Service</td>
        <td style="padding:12px 0;color:#1e293b;font-weight:600;text-align:right;font-size:14px">${service.name}</td>
      </tr>
      <tr style="border-bottom:1px solid #f1f5f9">
        <td style="padding:12px 0;color:#64748b;font-size:14px">Duration</td>
        <td style="padding:12px 0;color:#1e293b;text-align:right;font-size:14px">${formatDuration(service.durationMinutes)}</td>
      </tr>
      <tr style="border-bottom:1px solid #f1f5f9">
        <td style="padding:12px 0;color:#64748b;font-size:14px">Price</td>
        <td style="padding:12px 0;color:#1e293b;text-align:right;font-size:14px">${fmtPrice(service.price, service.currency)}</td>
      </tr>
      <tr style="border-bottom:1px solid #f1f5f9">
        <td style="padding:12px 0;color:#64748b;font-size:14px">Start time</td>
        <td style="padding:12px 0;color:#1e293b;font-weight:600;text-align:right;font-size:14px">${fmtDate(booking.slotStartUTC)}</td>
      </tr>
      <tr>
        <td style="padding:12px 0;color:#64748b;font-size:14px">Booking ID</td>
        <td style="padding:12px 0;color:#94a3b8;text-align:right;font-size:12px;font-family:monospace">${String(booking._id).slice(-8).toUpperCase()}</td>
      </tr>
    </table>

    ${booking.notes ? `<div style="margin-top:24px;padding:16px;background:#f8fafc;border-radius:8px;font-size:14px;color:#475569"><strong>Your note:</strong> ${booking.notes}</div>` : ''}

    <p style="margin-top:32px;color:#94a3b8;font-size:12px;text-align:center">
      Need to cancel? Reply to this email with your booking ID.<br/>
      Powered by SlotSync
    </p>
  </div>
</body>
</html>`;
}

function cancellationHtml(booking: IBooking, reason?: string): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;padding:32px">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:40px;border:1px solid #fecaca">
    <div style="text-align:center;margin-bottom:32px">
      <div style="width:56px;height:56px;background:#fef2f2;border-radius:50%;margin:0 auto 16px;line-height:56px;text-align:center;font-size:24px">❌</div>
      <h1 style="margin:0;color:#1e293b;font-size:22px">Booking Cancelled</h1>
      <p style="color:#64748b;margin:8px 0 0">Your appointment on ${fmtDate(booking.slotStartUTC)} has been cancelled.</p>
    </div>
    ${reason ? `<div style="padding:16px;background:#fef2f2;border-radius:8px;font-size:14px;color:#b91c1c"><strong>Reason:</strong> ${reason}</div>` : ''}
    <p style="margin-top:32px;color:#94a3b8;font-size:12px;text-align:center">Booking ID: ${String(booking._id).slice(-8).toUpperCase()} · Powered by SlotSync</p>
  </div>
</body>
</html>`;
}

// ─── Notification service ─────────────────────────────────────────────────────

export const notificationService = {
  /**
   * Send booking confirmation email.
   * Called after successful booking creation.
   * Never throws — fire-and-forget. See ADR-007.
   */
  async sendBookingConfirmation(booking: IBooking, service: IService): Promise<void> {
    await sendEmail({
      to: booking.customerEmail,
      subject: `Your ${service.name} appointment is confirmed`,
      html: bookingConfirmationHtml(booking, service),
      text: [
        `Hi ${booking.customerName},`,
        '',
        `Your ${service.name} appointment is confirmed.`,
        `Date: ${fmtDate(booking.slotStartUTC)}`,
        `Duration: ${formatDuration(service.durationMinutes)}`,
        `Price: ${fmtPrice(service.price, service.currency)}`,
        `Booking ID: ${String(booking._id).slice(-8).toUpperCase()}`,
        '',
        'See you soon! — SlotSync',
      ].join('\n'),
    });
  },

  /**
   * Send booking cancellation notification.
   * Called after status transitions to 'cancelled'.
   */
  async sendCancellationNotice(booking: IBooking, reason?: string): Promise<void> {
    await sendEmail({
      to: booking.customerEmail,
      subject: `Your appointment has been cancelled`,
      html: cancellationHtml(booking, reason),
      text: [
        `Hi ${booking.customerName},`,
        '',
        `Your appointment on ${fmtDate(booking.slotStartUTC)} has been cancelled.`,
        reason ? `Reason: ${reason}` : '',
        '',
        'Booking ID: ' + String(booking._id).slice(-8).toUpperCase(),
        '— SlotSync',
      ]
        .filter(Boolean)
        .join('\n'),
    });
  },
};
