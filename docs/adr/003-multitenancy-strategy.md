# ADR-003: Multi-Tenancy Strategy

## Status
Accepted

## Context
The system needs to serve multiple independent businesses (tenants) from the same application. Main approaches:

1. **DB-per-tenant**: Each tenant gets their own MongoDB database
2. **Schema-per-tenant**: Same cluster, different collections/schemas per tenant
3. **Shared DB, tenant-scoped**: All tenants in the same collections, rows tagged with `tenantId`

## Decision

**Shared database, tenant-scoped via `tenantId` field** on every tenant-owned document.

### Rationale:

**Why not DB-per-tenant?**
- Operational complexity scales linearly with tenant count (connection pools, backups, migrations)
- Cold-start latency for new tenant provisioning
- Prohibitive cost at small scale
- Connection pooling becomes the bottleneck at hundreds of tenants
- Suitable for enterprise plans with strict data isolation requirements — not for a SaaS MVP

**Why shared DB?**
- Single migration path for all tenants
- Efficient resource utilization
- Simple provisioning (create a Tenant document, done)
- Industry standard for SaaS at this scale (Stripe, Twilio, etc. use similar approaches)

### How data isolation is enforced:

1. **Repository layer**: Every method that reads tenant-owned data takes `tenantId: string` as a required parameter. TypeScript makes it a compile error to omit it.
2. **Middleware**: `resolveTenant` + `authorize` ensure `req.tenantId` is always present and matches `req.user.tenantId` before reaching any handler.
3. **Integration tests**: `rbac.test.ts` explicitly creates two tenants and verifies that credentials from Tenant A cannot access Tenant B's data.

### Tenant resolution:

Tenants are resolved from requests in two ways (priority order):
1. `X-Tenant-Slug` header (for API testing, Postman, mobile apps)
2. Subdomain of the `Host` header (e.g., `glamour-cuts.slotsync.io`)

Tenant lookups are cached in Redis (5-minute TTL) to avoid a DB hit per request. Cache is invalidated on any tenant update.

## Consequences

### Positive
- Simple operations (one DB to back up, monitor, migrate)
- Instant tenant provisioning
- Efficient at low-to-medium tenant counts
- Familiar pattern — well-understood failure modes

### Negative
- Risk of cross-tenant data leakage if a query is written without `tenantId` filter (mitigated by repository layer pattern)
- A noisy neighbor can impact shared DB performance (mitigated by MongoDB indexes and query limits)
- Cannot provide DB-level isolation guarantees (not suitable for tenants with strict compliance requirements)

### Migration path to DB-per-tenant:
If a tenant requires strict isolation (e.g., HIPAA), the repository layer provides a clean seam: swap the underlying Model with a tenant-specific connection without changing service or controller code.
