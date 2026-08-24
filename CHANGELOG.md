# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.6.0] - 2026-08-24

### Added
- Comprehensive README with architecture diagrams, decision explanations, and production awareness section
- Seed script (`npm run seed`) — creates Glamour Cuts demo tenant with 5 users, 6 services, 3 staff, availability schedules, and sample bookings
- OpenAPI 3.0.3 specification with interactive Swagger UI at `/api-docs`
- `.env.example` with all variables documented

## [0.5.0] - 2026-08-24

### Added
- Rate limiting (ADR-006): fixed-window counter using Redis `INCR` to prevent brute force and slot-enumeration.
  - Graceful degradation: passes through if Redis is unavailable.
  - Limits: 5/min login, 10/min booking, 60/min slot queries.
- Idempotency middleware: `X-Idempotency-Key` support for safe POST retries.
  - Atomic `SET NX` locks to return 409 for concurrent identical requests.
  - Caches and replays successful responses for duplicate keys.
- Notifications (ADR-007): fire-and-forget email delivery.
  - `nodemailer` transport abstraction (SMTP in production, Ethereal in dev, silent in tests).
  - HTML email templates for booking confirmations and cancellations.
  - Booking service triggers emails asynchronously (doesn't block API response).

### Tests
- `rateLimiter.test.ts`: tests limit enforcement, headers, and graceful degradation.
- `idempotency.test.ts`: tests in-flight 409s, response replay, and pass-through.
- 82/82 tests passing across 11 suites.
## [0.4.0] - 2026-08-24

### Added
- Booking model: unique compound index (tenantId, staffMemberId, slotStartUTC) — the DB-level concurrency guarantee
- BookingStatus enum + transition map (pending→confirmed→completed|cancelled|no_show)
- Slot computation engine (lib/slotEngine.ts): pure function, handles exceptions, DST, buffer time
- BookingRepository: catches MongoDB 11000 → ConflictError (409) — no app-level locking
- BookingService: schedule-window validation (TOCTOU-safe), status state machine enforcement
- Public booking endpoints: GET /api/bookings/slots, POST /api/bookings (no auth required)
- Authenticated endpoints: GET /api/bookings, GET /api/bookings/:id, PATCH /api/bookings/:id/status
- ADR-005: Concurrency strategy (unique index vs Redis locks, optimistic locking, upsert)
- React UI: multi-step booking flow (service → stylist → time → details → confirmation)
  - Framer Motion animations: slide transitions, staggered card entrance, spring animations
  - Glassmorphism cards, indigo/violet gradient, Inter font
  - Animated checkmark confirmation screen
  - Slot chip grid with staggered delay entrance
  - Ghost/primary button variants with hover + tap spring feedback

### Tests
- slotEngine.test.ts: 9 pure unit tests (no DB) — slots, exclusions, exceptions, buffer
- booking.test.ts: slot query, public create, double-booking (409), past slot, invalid time, list, state machine
- **concurrency.test.ts: 10 parallel requests → exactly 1 success (201), 9 conflicts (409)**

### Fixed
- Removed TOCTOU slot validation race from createBooking — schedule-window check now uses empty existingBookings, DB unique index handles the conflict atomically

## [0.3.0] - 2026-08-23

### Added
- Service model: name (unique per tenant), durationMinutes, price (integer cents), currency, color, soft-delete
- StaffMember model: scheduling profile linking a Staff user to their qualified services
- Availability model: embedded weekly schedule + date exceptions, IANA timezone (local time storage, not UTC)
- ServiceRepository, StaffMemberRepository, AvailabilityRepository (all tenant-scoped by type signature)
- ServiceService: name uniqueness enforcement, soft-delete (isActive=false) preserving booking history
- StaffMemberService: validates userId has role=STAFF, validates serviceIds belong to tenant, creates default empty Availability on creation
- AvailabilityService: Luxon timezone validation, overlapping slot detection, PUT-replaces-all upsert semantics
- Service routes: GET|POST /api/services, GET|PATCH|DELETE /api/services/:id
- Staff routes: GET|POST /api/staff, GET|PATCH|DELETE /api/staff/:id, GET|PUT /api/staff/:id/availability
- ADR-004: Availability data model (embedded exceptions, local-timezone storage rationale, 1:1 cardinality)

### Tests
- service.test.ts: CRUD, duplicate name (409), tenant isolation (cross-tenant GET → 404 not 403), soft-delete
- staffMember.test.ts: create, duplicate (409), wrong-role guard (400), cross-tenant serviceId (404), default availability
- availability.test.ts: set schedule, idempotent upsert, overlap detection (400), invalid timezone (400), exceptions, GET

## [0.2.0] - 2026-08-19

### Added
- Tenant model (slug, timezone, plan, isActive) with compound indexes
- User model with role enum (superadmin, tenant_owner, tenant_admin, staff, customer)
- RefreshToken model with TTL index for automatic expiry cleanup
- JWT access + refresh token authentication (15m access / 7d refresh)
- Refresh token rotation — stolen tokens can only be used once
- Token hashing (sha256) — raw tokens never persisted
- Separate RefreshToken collection enabling multi-device sessions and per-device logout
- Bcrypt password hashing with configurable rounds
- `resolveTenant` middleware — resolves tenant from X-Tenant-Slug header or subdomain
- `authenticate` middleware — JWT verification, populates req.user
- `authorize` middleware — RBAC with tenant membership enforcement (cross-tenant access blocked)
- `requireTenant` middleware — enforces tenant context on tenant-scoped routes
- `validate` middleware — generic Zod schema validation factory
- TenantRepository, UserRepository, RefreshTokenRepository (tenant-scoped by type signature)
- AuthService (register, login, refreshTokens, logout, logoutAll)
- TenantService (create with atomic owner creation, getBySlug, update, list)
- Auth routes: POST /api/auth/{register,login,refresh,logout,logout-all}
- Tenant routes: CRUD on /api/tenants (SuperAdmin only)
- User routes: GET /api/users/me (any auth), GET /api/users (TenantAdmin+)
- Redis-backed tenant lookup cache (5-min TTL, busted on tenant update)
- ADR-002: Authentication Strategy (JWT + refresh token rotation)
- ADR-003: Multi-tenancy Strategy (shared DB, tenant-scoped via tenantId)

### Tests
- auth.test.ts: full auth lifecycle (register, login, token rotation, logout, replay prevention)
- rbac.test.ts: cross-tenant isolation (Tenant A token rejected on Tenant B), role hierarchy

### Fixed
- jest.config.cjs: moduleNameMapper strips .js suffix for NodeNext-style imports in CJS test mode
- resolveTenant: subdomain extraction ignores IP octets and numeric-only values


### Added
- Project scaffolding with TypeScript, Express, MongoDB, and Redis
- Docker Compose setup with MongoDB replica set and Redis
- Health check endpoint (`GET /api/health`) with MongoDB and Redis status
- Centralized error handling with typed error classes (`AppError`, `ValidationError`, `NotFoundError`, `ConflictError`, `ForbiddenError`, `UnauthorizedError`)
- Structured logging with Pino (pretty-printing in development, JSON in production)
- Environment variable validation with Zod (fail-fast on startup)
- Request ID tracking middleware (UUID per request via `X-Request-Id` header)
- Security headers with Helmet
- CORS configuration (origin from env)
- Async handler utility for Express route error propagation
- ESLint + Prettier configuration for consistent code style
- Jest + Supertest + mongodb-memory-server test infrastructure
- Multi-stage Docker builds for server and client
- Minimal React + Vite client with health check display
- Nginx reverse proxy for client container
- Architecture Decision Record: Tech Stack (ADR-001)
- Graceful shutdown handling (SIGTERM/SIGINT)
