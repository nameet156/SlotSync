# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
