import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Lazily initialised transporter.
 *
 * Strategy (in priority order):
 *  1. SMTP_HOST set → use real SMTP (production / staging)
 *  2. NODE_ENV === 'test' → use nodemailer's built-in JSON stub transport
 *     (no network calls, no Ethereal, zero config in tests)
 *  3. Development fallback → create an Ethereal test account on first use
 *     and log the preview URL so you can see the rendered email
 *
 * This means the service works out of the box in every environment without
 * any extra setup — no environment variables required for local development.
 */
let transporter: Transporter | null = null;

async function getTransporter(): Promise<Transporter | null> {
  if (transporter) return transporter;

  if (env.SMTP_HOST) {
    // Production / staging SMTP
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ?? 587,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
    logger.info({ host: env.SMTP_HOST }, 'Email transport: production SMTP');
    return transporter;
  }

  if (env.NODE_ENV === 'test') {
    // Silent stub — swallows all emails, no network calls
    transporter = nodemailer.createTransport({ jsonTransport: true });
    return transporter;
  }

  // Development: Ethereal (fake SMTP — emails are viewable in browser)
  try {
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    logger.info(
      { user: testAccount.user },
      'Email transport: Ethereal test account created',
    );
  } catch (err) {
    logger.warn({ err }, 'Could not create Ethereal test account — emails will be no-ops');
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }

  return transporter;
}

/**
 * Send an email.
 *
 * Never throws — email failures are logged as warnings and the calling code
 * continues. Email delivery is best-effort; the booking still succeeds.
 * See ADR-007 for the rationale behind synchronous fire-and-forget delivery.
 */
export async function sendEmail(payload: EmailPayload): Promise<void> {
  if (env.NODE_ENV === 'test') return; // Complete no-op in tests

  try {
    const transport = await getTransporter();
    if (!transport) return;

    const info = await transport.sendMail({
      from: env.EMAIL_FROM,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    });

    // Log Ethereal preview URL for development convenience
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      logger.info({ to: payload.to, previewUrl }, 'Email sent (Ethereal preview)');
    } else {
      logger.info({ to: payload.to, messageId: info.messageId }, 'Email sent');
    }
  } catch (err) {
    // Fire-and-forget — log and swallow. See ADR-007.
    logger.warn({ err, to: payload.to }, 'Failed to send email — booking unaffected');
  }
}
