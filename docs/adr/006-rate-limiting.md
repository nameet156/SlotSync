# ADR-006: Rate Limiting Strategy

## Status
Accepted

## Context

A public-facing booking API is vulnerable to two threat classes:

1. **Brute-force / credential stuffing** — automated login attempts against
   `/api/auth/login` with leaked credential lists.
2. **Slot-enumeration / denial-of-availability** — scripts that probe
   `GET /api/bookings/slots` and then fire many `POST /api/bookings` requests
   to monopolise slots or stress the database.

We need rate limiting that is:
- Correct across horizontally-scaled instances (in-memory counters don't work)
- Resilient to Redis unavailability (don't block requests when Redis is down)
- Simple enough to audit in a code review

## Decision

### Fixed-window counter with Redis INCR

For each request, compute a bucket key:
```
rl:{path}:{identifier}:{floor(now / windowSeconds)}
```

Use Redis `INCR` (atomic) to increment the counter. If the result exceeds the
limit, return 429. On the first increment, set an `EXPIRE` so the key
self-cleans.

**Limits applied:**

| Route | Limit | Window | Identifier |
|---|---|---|---|
| POST /api/auth/login | 5 | 60s | IP |
| POST /api/auth/register | 10 | 60s | IP |
| POST /api/auth/refresh | 20 | 60s | IP |
| POST /api/bookings | 10 | 60s | IP |
| GET /api/bookings/slots | 60 | 60s | IP |
| GET/PATCH /api/bookings/* | 120–30 | 60s | User ID |

### Why fixed window over sliding window?

**Sliding window** (Redis sorted-set ZADD/ZREMRANGEBYSCORE) is more precise — it
eliminates the "burst at window boundary" problem. However:
- O(N) memory per client where N = requests in window
- 2–3 Redis commands per request vs 1–2 for fixed window
- For the threat models above, a boundary burst of 2× limit for 1 second is
  not materially harmful and is accepted

**Fixed window** uses O(1) memory per client, costs 1–2 Redis ops, and is
trivially auditable.

### Why not express-rate-limit?

`express-rate-limit` with the `rate-limit-redis` adapter would work, but adds
two additional dependencies. Writing a direct ioredis implementation:
- Removes transitive dependency risk
- Gives us full control over key schema and header names
- Is ~40 lines of code, easily auditable
- Demonstrates the Redis pattern explicitly (relevant for a portfolio project)

### Graceful degradation

If `redisClient === null` (Redis unavailable), the middleware calls `next()`
unconditionally. Rate limiting is a defence-in-depth measure, not a correctness
requirement — the system must serve requests even without Redis.

This is consistent with the Phase 1 decision that Redis is an optional
performance/security layer, not a core dependency.

## Consequences

### Positive
- Brute-force attempts against `/login` are blocked after 5 attempts/minute per IP
- Slot-enumeration scripts are limited to 60 reads and 10 bookings per minute
- Standard `X-RateLimit-*` headers inform clients of their limit and remaining budget
- Zero service degradation if Redis is unavailable

### Negative
- **Boundary burst**: at a window boundary, up to 2× limit requests can succeed
  in a short period. Acceptable for this threat model.
- **IP-based identification fails behind shared NAT**: all users behind a corporate
  NAT share one rate limit. A future improvement is to identify by JWT user ID
  for authenticated routes (partially addressed: authenticated endpoints use 'user').
- In-flight counters are lost on Redis restart (counters reset — not a safety concern)
