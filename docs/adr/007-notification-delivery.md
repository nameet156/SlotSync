# ADR-007: Notification Delivery Strategy

## Status
Accepted

## Context

When a booking is created or cancelled, the customer should receive an email.
The question is not whether to send it, but **when** and **how** — specifically,
whether email delivery should be:

1. **Synchronous (inline)** — send before returning the API response
2. **Fire-and-forget (async inline)** — trigger send, return response immediately,
   log failure if it occurs
3. **Queue-based (async deferred)** — put a message on a queue (Redis, SQS, etc.)
   and have a worker process it separately

## Decision

**Fire-and-forget (option 2)**

Email is initiated immediately after the booking is created/cancelled, but the
API response is not held waiting for the email to complete:

```typescript
bookingRepository.create(data).then((booking) => {
  notificationService.sendBookingConfirmation(booking, service).catch(() => {});
  return booking;
});
```

Failures are logged as warnings and swallowed — they never surface to the caller.

## Why not synchronous?

Synchronous delivery would add the SMTP round-trip (typically 200ms–2s) to every
booking response. This bloats P99 latency significantly and creates a hard
dependency: if the SMTP server is down, bookings fail to create. Email is not
a correctness concern — the booking is valid whether or not the email arrived.

## Why not a queue?

A proper message queue (Redis Streams, BullMQ, SQS) would provide:
- Reliable delivery with automatic retries on failure
- Decoupled worker processes
- Dead-letter queues for permanent failures
- Exactly-once delivery semantics

This is the right choice for a production system with SLA requirements. However,
it adds significant complexity:
- A separate worker process to manage
- Queue infrastructure to provision and monitor
- Complex testing (need to drain and inspect queues in tests)

For a portfolio project demonstrating **architectural awareness**, the deliberate
choice is to implement fire-and-forget now and document exactly why a queue would
be used in production — rather than adding infrastructure that obscures the
primary skills being demonstrated (multi-tenancy, concurrency, RBAC).

## Production upgrade path

Switching from fire-and-forget to a queue requires only changing `notification.service.ts`:

```typescript
// Current (fire-and-forget)
notificationService.sendBookingConfirmation(booking, service).catch(() => {});

// Future (BullMQ queue)
await emailQueue.add('booking-confirmation', { bookingId, serviceId });
```

The `notification.service.ts` interface remains unchanged; the delivery mechanism
is an implementation detail behind it.

## Email transport layering

The `email.ts` module selects its transport based on environment:

| Environment | Transport |
|---|---|
| `NODE_ENV=test` | Silent stub — no network calls, no Ethereal account |
| Development (no SMTP config) | Ethereal test account — preview URL logged to console |
| Staging/Production | Real SMTP via SMTP_HOST/PORT/USER/PASS env vars |

This means emails work correctly in all environments with zero configuration for
local development, while the production path is ready to plug in any SMTP provider
(SendGrid, SES, Postmark) by setting four environment variables.

## Consequences

### Positive
- Booking response time is unaffected by email delivery
- SMTP outages do not cause booking failures
- Zero infrastructure overhead vs queue approach
- Clean upgrade path to BullMQ/Redis Streams documented and prepared

### Negative
- Email delivery is best-effort — if the process crashes after the booking is
  created but before the email send completes, no retry occurs
- No visibility into failed deliveries beyond a log warning
- Not suitable for systems with contractual email SLAs

These trade-offs are explicitly accepted for this portfolio scope.
