# ADR-002: Authentication Strategy

## Status
Accepted

## Context
The system needs to authenticate users across multiple tenants. Options considered:

1. **Session-based auth** (server-side sessions, e.g., express-session + Redis)
2. **JWT access tokens only** (stateless, but no revocation)
3. **JWT access + refresh tokens** (stateless access, revocable via refresh token)
4. **Opaque tokens** (server-side lookup on every request)

## Decision

**JWT access tokens (short-lived, 15m) + rotating refresh tokens (long-lived, 7d)** stored in a dedicated `RefreshToken` collection (hashed).

### Key choices:

**Separate RefreshToken collection** over storing a single hash on the User document:
- Enables multiple concurrent sessions (different devices)
- Enables per-device logout (revoke one token without affecting others)
- Auto-cleanup via MongoDB TTL index (no manual expiry job)
- Cost: one extra DB read per token refresh (acceptable)

**Refresh token rotation** on every use:
- Old token is deleted and a new one issued on each `/auth/refresh` call
- A stolen token can only be used once before it's invalidated
- If an attacker uses the stolen token first, the legitimate user's next refresh fails — detectable anomaly

**Tokens stored hashed** (sha256) in DB:
- Raw token is never persisted; only its hash
- sha256 is sufficient here (tokens are already high-entropy random JWTs)

**Access tokens are NOT stored** anywhere:
- Verified by signature only
- Compromise window is bounded by the 15m expiry
- Short expiry is a deliberate tradeoff: slightly worse UX vs. no revocation needed

## Consequences

### Positive
- Stateless access token verification (no DB hit per request)
- Refresh tokens are revocable
- Multi-device sessions
- Auto-cleanup of expired tokens via TTL

### Negative
- Access tokens cannot be immediately revoked (15m window after logout)
- Extra DB round-trip per token refresh
- More complexity than session-based auth

### Neutral
- For immediate revocation of access tokens, a Redis blocklist could be added later (not implemented — YAGNI for portfolio scope)
