# ADR-005: Concurrency Strategy for Booking Creation

## Status
Accepted

## Context

A multi-tenant booking system must guarantee that no two bookings can occupy the
same staff member at the same time. This is a classic concurrency problem: if two
customers request the same slot simultaneously, exactly one should succeed and the
other should receive an informative error.

We evaluated four strategies:

1. **Unique compound index** (chosen)
2. Pessimistic locking via Redis SETNX / Redlock
3. Optimistic locking via a version/ETag field
4. `findOneAndUpdate` with upsert

## Decision

### Unique compound index on `(tenantId, staffMemberId, slotStartUTC)`

```javascript
bookingSchema.index(
  { tenantId: 1, staffMemberId: 1, slotStartUTC: 1 },
  { unique: true }
);
```

The `Booking` collection has this index declared. The repository's `create()`
method catches MongoDB error code `11000` (duplicate key) and re-throws it as a
`ConflictError` (HTTP 409).

## Why not the alternatives?

### Redis SETNX / Redlock
**Rejected.** Requires Redis to be available for correctness, not just performance.
SlotSync already uses Redis as an optional cache — if Redis is unavailable, the
system degrades gracefully (cache misses). Making Redis a correctness dependency
for bookings would break that graceful degradation guarantee. Additionally,
Redlock requires careful implementation to handle clock drift, failover, and
lock TTL expiry under load.

### Optimistic locking (version field + retry)
**Rejected.** Adds complexity: clients must implement retry logic, and the
server must handle the retry loop. Under high concurrency, retries amplify load
instead of shedding it. The unique index approach doesn't retry — it rejects
immediately, which is the correct user-facing behaviour (you missed it, pick
another slot).

### `findOneAndUpdate` with upsert
**Rejected.** This would require a "check slot exists" step followed by the
upsert, reintroducing a TOCTOU (time-of-check/time-of-use) race window between
the check query and the write. The unique index approach eliminates this race
entirely because the uniqueness check and the write are a single atomic operation
inside MongoDB's storage engine.

## How it works

```
Request A (slot 14:00)   ──────────────── INSERT (wins, ACK)
Request B (slot 14:00)   ──────────────── INSERT (11000 DupKey → 409 Conflict)
```

MongoDB serialises concurrent writes at the B-tree level. Even under maximally
concurrent load, exactly one insert succeeds for any given `(tenantId,
staffMemberId, slotStartUTC)` triple. The second request sees a duplicate key
error synchronously, with no application-level coordination required.

## Consequences

### Positive
- Zero additional infrastructure (no Redis lock manager, no optimistic retry loop)
- Stateless — correctness does not depend on Redis availability
- Simple to reason about — the index IS the lock
- Verifiable with a straightforward concurrency test: N parallel requests,
  exactly 1 succeeds
- MongoDB's MVCC ensures the index check and insert are truly atomic

### Negative
- **Constraint**: `slotStartUTC` must be the authoritative identifier for a slot.
  Two back-to-back slots at the same time (different staff) are allowed —
  `staffMemberId` disambiguates them.
- No "queue" behaviour — second request fails immediately rather than waiting.
  This is intentional: stale slot data would require re-fetching available slots.

## Verification

```typescript
// concurrency.test.ts
const N = 10;
const results = await Promise.allSettled(
  Array.from({ length: N }, () => createBooking(sameSlot))
);
expect(results.filter(r => r.value?.status === 201)).toHaveLength(1);
expect(results.filter(r => r.value?.status === 409)).toHaveLength(N - 1);
```
