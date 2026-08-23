# ADR-004: Availability Data Model

## Status
Accepted

## Context

Staff members have recurring weekly availability (e.g., "Mon–Fri 9am–5pm") and one-off exceptions (holidays, time off, special hours). This data is the input to the slot computation engine in Phase 3.

Key decisions:
1. Where to store exceptions — embedded in one document vs. separate collection?
2. How to handle timezones — store times in UTC or local time?
3. Relationship cardinality — 1:1 or 1:N between StaffMember and Availability?

## Decisions

### 1. Embedded exceptions in one Availability document per staff member

**Chosen**: One `Availability` document per staff member, embedding both `weeklySchedule` and `exceptions` arrays.

**Alternatives considered**:
- Separate `AvailabilityException` collection (one document per exception date)

**Rationale**:

The slot computation engine always needs the full schedule *and* all exceptions together. Embedding gives both in a single `findOne()` — no second round-trip.

Exceptions are bounded in practice: a staff member won't accumulate more than a few hundred exceptions per year. MongoDB's 16MB document limit is nowhere near a concern.

The update semantics are simpler: PUT replaces the whole document (upsert), avoiding complex partial-merge logic that would be required if exceptions were a separate collection.

**Trade-off**: If exception history were retained indefinitely across multiple years, querying "all exceptions for a staff member between date X and Y" would become inefficient (document scan). A future migration to a separate collection is straightforward via the repository pattern.

### 2. Times stored in local timezone, NOT UTC

**Chosen**: `weeklySchedule` times (e.g. `"09:00"`, `"17:00"`) are stored as plain strings alongside an explicit `timezone` field (IANA, e.g. `"America/New_York"`).

**Alternatives considered**:
- Store as UTC offset strings (e.g. `"14:00+05:30"`)
- Store as minutes-since-midnight UTC

**Rationale**:

Recurring availability expresses *human intent*: "I work from 9am to 5pm every Monday." That intent is tied to a local clock, not a UTC value.

If we stored `"14:00 UTC"` (because the office is UTC+5:30 today), and then:
- A DST transition occurs → the local time that maps to "9am" shifts; stored UTC time is now wrong
- The `timezone` config is updated → all stored UTC values silently represent the wrong local time

By storing `{ startTime: "09:00", timezone: "America/New_York" }`, we preserve the intent. The booking engine (Phase 3) uses Luxon to expand these into concrete UTC `[slotStart, slotEnd]` windows for each upcoming date, correctly accounting for DST.

### 3. 1:1 Availability per StaffMember

**Chosen**: Compound unique index `{ tenantId: 1, staffMemberId: 1 }` on the Availability collection.

**Rationale**: A staff member has one active schedule at a time. PUT replaces it entirely (idempotent). Schedule versioning / history is out of scope.

## Consequences

### Positive
- Single DB read for all data needed by the slot computation engine
- Simple idempotent PUT-replaces-all semantics
- Correct DST handling by design — timezone intent is preserved
- No complex partial-update merge logic

### Negative
- Cannot efficiently query "all exceptions on date X across all staff" (requires a collection scan). Not a needed query pattern.
- Full document replacement on every schedule change (minor write overhead, acceptable at this scale)

### Migration path
If per-exception querying becomes necessary, the repository layer provides a clean seam: swap the embedded array with a separate collection query in `AvailabilityRepository` without changing any service or controller code.
