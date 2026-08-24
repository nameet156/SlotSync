# SlotSync

> A multi-tenant SaaS booking and scheduling system that demonstrates backend engineering skills: **multi-tenancy isolation**, **concurrency correctness**, and **role-based access control at multiple granularities**.

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/MongoDB-8.x-47A248?logo=mongodb&logoColor=white" />
  <img src="https://img.shields.io/badge/Redis-7.x-DC382D?logo=redis&logoColor=white" />
  <img src="https://img.shields.io/badge/Tests-82%20passing-brightgreen" />
</p>

---

## Why This Project?

This is my second portfolio project, designed to complement my first (a LIMS on the MERN stack focused on domain modeling and audit trails). SlotSync demonstrates a **different set of backend skills**:

| Skill | How It's Demonstrated |
|---|---|
| **Concurrency correctness** | Unique compound index prevents double-booking; 10-parallel-request test proves it |
| **Multi-tenancy** | Tenant-scoped data isolation at the repository layer; zero cross-tenant data leakage |
| **RBAC** | Five-level role hierarchy with middleware enforcement at multiple granularities |
| **Architecture** | Clean layering (Route → Controller → Service → Repository → Model) |
| **Decision documentation** | 7 Architecture Decision Records explaining *why*, not just *what* |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Client (React)                          │
│  Multi-step booking flow · Framer Motion · Tailwind · Vite      │
└──────────────────────────────┬──────────────────────────────────┘
                               │ HTTP/JSON
┌──────────────────────────────▼──────────────────────────────────┐
│                     Express API Server                           │
│                                                                  │
│  Middleware Pipeline:                                            │
│  ┌──────────┐ ┌───────────┐ ┌───────────┐ ┌──────────────────┐  │
│  │ Helmet   │→│ RequestId │→│ Resolve   │→│ Rate Limiter     │  │
│  │ CORS     │ │           │ │ Tenant    │ │ (Redis INCR)     │  │
│  └──────────┘ └───────────┘ └───────────┘ └──────────────────┘  │
│                                                                  │
│  ┌──────────┐ ┌───────────┐ ┌───────────┐ ┌──────────────────┐  │
│  │ Authen-  │→│ Authorize │→│ Validate  │→│ Idempotency      │  │
│  │ ticate   │ │ (RBAC)    │ │ (Zod)     │ │ (Redis SET NX)   │  │
│  └──────────┘ └───────────┘ └───────────┘ └──────────────────┘  │
│                                                                  │
│  Route → Controller → Service → Repository → Mongoose Model     │
│                          ↓                                       │
│                   Notification Service (nodemailer)               │
└──────────────────────────────┬──────────────────────────────────┘
                               │
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
        ┌──────────┐   ┌──────────────┐  ┌──────────┐
        │ MongoDB  │   │ Redis        │  │ SMTP     │
        │ (Replica │   │ (Cache +     │  │ (Email   │
        │  Set)    │   │  Rate Limit) │  │  Notif.) │
        └──────────┘   └──────────────┘  └──────────┘
```

### Layering Philosophy

Each layer has a single responsibility and a strict dependency direction:

| Layer | Responsibility | Depends On |
|---|---|---|
| **Routes** | URL mapping, middleware wiring | Controllers |
| **Controllers** | HTTP ↔ domain translation, status codes | Services |
| **Services** | Business rules, validation, orchestration | Repositories |
| **Repositories** | Data access, tenant scoping, error mapping | Models |
| **Models** | Schema definition, indexes, Mongoose hooks | Nothing |

**Why this matters:** A reviewer can trace any request through exactly 5 layers. Business logic never leaks into controllers; data access never leaks into services.

---

## Key Engineering Decisions

### 1. Concurrency: Unique Index, Not Locks

The booking system must guarantee that two customers requesting the same slot simultaneously don't both succeed. We evaluated four approaches:

| Approach | Rejected Because |
|---|---|
| Redis SETNX/Redlock | Makes Redis a correctness dependency (currently optional) |
| Optimistic locking | Requires client retry loops; amplifies load under contention |
| findOneAndUpdate+upsert | Still has a TOCTOU window between check and write |
| **Unique compound index** ✅ | Atomic at the storage engine level; zero application code needed |

```javascript
// The index IS the lock
bookingSchema.index(
  { tenantId: 1, staffMemberId: 1, slotStartUTC: 1 },
  { unique: true }
);
```

MongoDB duplicate key error `11000` → caught in repository → `ConflictError` → HTTP 409.

**Proof:** `concurrency.test.ts` fires 10 parallel booking requests for the same slot. Exactly 1 succeeds (201), exactly 9 get 409.

> 📄 Full rationale: [ADR-005: Concurrency Strategy](docs/adr/005-concurrency-strategy.md)

### 2. Multi-Tenancy: Repository-Level Isolation

Every database query method in every repository takes `tenantId` as its **required first parameter**. This is enforced structurally — not by convention or middleware alone.

```typescript
// It's impossible to accidentally query across tenants:
class ServiceRepository {
  async findById(tenantId: string, id: string) {
    return Service.findOne({ _id: id, tenantId });  // always scoped
  }
}
```

Cross-tenant access attempts return 404 (not 403) to avoid leaking information about resource existence.

> 📄 Full rationale: [ADR-003: Multi-Tenancy Strategy](docs/adr/003-multitenancy-strategy.md)

### 3. Slot Engine: Pure Functions, No Side Effects

The slot computation engine (`lib/slotEngine.ts`) is a **pure function** — it takes availability rules and existing bookings as inputs and returns available time windows. Zero database calls.

This makes it:
- **Trivially testable** — 9 unit tests, no MongoMemoryServer needed
- **DST-safe** — uses Luxon for timezone conversion; times stored as local strings in the staff member's IANA timezone, converted to UTC only at query time

### 4. Rate Limiting: Fixed-Window with Graceful Degradation

Rate limits use Redis `INCR` with a fixed-window counter. If Redis goes down, all requests are allowed through — rate limiting is defence-in-depth, not a correctness requirement.

| Route | Limit | Why |
|---|---|---|
| `POST /auth/login` | 5/min/IP | Brute-force defence |
| `POST /bookings` | 10/min/IP | Slot hoarding prevention |
| `GET /bookings/slots` | 60/min/IP | Generous read limit |

> 📄 Full rationale: [ADR-006: Rate Limiting](docs/adr/006-rate-limiting.md)

### 5. Idempotency Keys: Safe Client Retries

`POST /api/bookings` supports an `X-Idempotency-Key` header. Duplicate requests replay the cached response from Redis instead of creating a second booking. Concurrent in-flight duplicates are blocked with `SET NX`.

### 6. Notifications: Fire-and-Forget, Not Queued

Email delivery is triggered after booking creation but never blocks the API response. Transport auto-configures: Ethereal (dev), silent (test), SMTP (production).

**Why not a queue?** Documented trade-off — a queue (BullMQ, SQS) would be correct for production SLAs, but adds infrastructure that obscures the primary skills being demonstrated.

> 📄 Full rationale: [ADR-007: Notification Delivery](docs/adr/007-notification-delivery.md)

---

## API Overview

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | — | Health check |
| `POST` | `/api/auth/register` | — | Register user |
| `POST` | `/api/auth/login` | — | Login → JWT pair |
| `POST` | `/api/auth/refresh` | — | Rotate tokens |
| `POST` | `/api/auth/logout` | ✅ | Revoke refresh token |
| `POST` | `/api/auth/logout-all` | ✅ | Revoke all sessions |
| `CRUD` | `/api/tenants` | 🔐 SuperAdmin | Tenant management |
| `CRUD` | `/api/services` | 🔐 Admin+ | Service catalog |
| `CRUD` | `/api/staff` | 🔐 Admin+ | Staff + availability |
| `GET` | `/api/bookings/slots` | — | Available time windows |
| `POST` | `/api/bookings` | — | Create booking (public) |
| `GET` | `/api/bookings` | 🔐 Admin+ | List bookings |
| `PATCH` | `/api/bookings/:id/status` | 🔐 Admin+ | Transition status |

📖 **Interactive API docs:** Start the server and visit `http://localhost:3000/api-docs`

---

## Role-Based Access Control

Five roles with a strict hierarchy:

```
SuperAdmin > TenantOwner > TenantAdmin > Staff > Customer
```

| Operation | Customer | Staff | TenantAdmin | TenantOwner | SuperAdmin |
|---|:---:|:---:|:---:|:---:|:---:|
| Create booking | ✅ | ✅ | ✅ | ✅ | ✅ |
| View own bookings | ✅ | ✅ | ✅ | ✅ | ✅ |
| Manage services | — | — | ✅ | ✅ | ✅ |
| Manage staff | — | — | ✅ | ✅ | ✅ |
| Manage tenants | — | — | — | — | ✅ |

A user's `tenantId` is checked against the request's resolved tenant. Cross-tenant access is rejected with 403 (SuperAdmin bypasses this check).

---

## Booking Status State Machine

```
                    ┌──────────────┐
                    │   pending    │
                    └──────┬───────┘
                           │
                  ┌────────▼────────┐
                  │   confirmed     │
                  └───┬─────┬───┬──┘
                      │     │   │
              ┌───────▼┐ ┌──▼───▼──────┐
              │completed│ │  cancelled  │
              └────────┘ └─────────────┘
                          ┌──────────┐
                          │  no_show │
                          └──────────┘
```

Illegal transitions (e.g., `completed → cancelled`) are rejected with 400. The transition map is encoded as data, not if/else chains.

---

## Getting Started

### Prerequisites

- **Node.js** ≥ 20
- **Docker** + Docker Compose (for MongoDB replica set + Redis)

### Quick Start

```bash
# 1. Clone and install
git clone <repo-url> slotsync && cd slotsync
cd server && npm install
cd ../client && npm install && cd ..

# 2. Start infrastructure
docker compose up -d   # MongoDB (replica set) + Redis

# 3. Configure environment
cp server/.env.example server/.env
# Edit .env with your MongoDB URI and Redis URL

# 4. Seed demo data
cd server && npm run seed

# 5. Start the API server
npm run dev

# 6. Start the client (separate terminal)
cd client && npm run dev
```

### Environment Variables

| Variable | Required | Default | Description |
|---|:---:|---|---|
| `MONGODB_URI` | ✅ | — | MongoDB connection string (must be a replica set) |
| `REDIS_URL` | In prod | — | Redis connection string |
| `JWT_ACCESS_SECRET` | ✅ | — | HMAC secret for access tokens |
| `JWT_REFRESH_SECRET` | ✅ | — | HMAC secret for refresh tokens |
| `JWT_ACCESS_EXPIRY` | — | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRY` | — | `7d` | Refresh token TTL |
| `BCRYPT_ROUNDS` | — | `12` | bcrypt cost factor |
| `CORS_ORIGIN` | — | `http://localhost:5173` | Allowed CORS origin |
| `SMTP_HOST` | — | — | SMTP server (if absent, uses Ethereal in dev) |
| `SMTP_PORT` | — | `587` | SMTP port |
| `SMTP_USER` | — | — | SMTP username |
| `SMTP_PASS` | — | — | SMTP password |
| `EMAIL_FROM` | — | `SlotSync <noreply@slotsync.app>` | Sender address |

### Demo Credentials

After running `npm run seed`:

| Role | Email | Password |
|---|---|---|
| Tenant Owner | `owner@glamour-cuts.com` | `Password123!` |
| Tenant Admin | `admin@glamour-cuts.com` | `Password123!` |
| Staff | `jane@glamour-cuts.com` | `Password123!` |

---

## Testing

```bash
cd server

# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run specific suite
npx jest slotEngine    # Pure unit tests (no DB)
npx jest concurrency   # THE critical test
npx jest booking       # Integration tests
```

### Test Architecture

| Suite | Type | Tests | What It Proves |
|---|---|---|---|
| `health` | Integration | 2 | Server boots, responds to health check |
| `auth` | Integration | 16 | JWT flow, token rotation, logout |
| `rbac` | Integration | 11 | Role hierarchy enforcement, cross-tenant blocking |
| `service` | Integration | 8 | CRUD, soft delete, duplicate name detection |
| `staffMember` | Integration | 6 | CRUD, cross-tenant service link prevention |
| `availability` | Integration | 9 | Weekly schedule, exceptions, overlap detection |
| `slotEngine` | **Unit** | 9 | Pure slot computation (no DB, no mocks) |
| `booking` | Integration | 10 | Public booking, state machine, slot validation |
| **`concurrency`** | **Integration** | **2** | **10 parallel → 1 success, 9 conflicts** |
| `rateLimiter` | Unit | 4 | Limit enforcement, graceful degradation |
| `idempotency` | Unit | 5 | Cache replay, in-flight blocking |

**Total: 82 tests, 11 suites, ~17s runtime**

Integration tests use `MongoMemoryReplSet` — a real MongoDB replica set in-process — ensuring indexes and transactions behave identically to production.

---

## Project Structure

```
slotsync/
├── client/                     # React + Vite + Tailwind + Framer Motion
│   └── src/
│       ├── App.tsx             # 5-step booking flow
│       ├── components.tsx      # Reusable animated UI components
│       └── types.ts            # Shared types and formatters
│
├── server/
│   └── src/
│       ├── config/             # Environment validation, Swagger spec
│       ├── controllers/        # Thin HTTP handlers
│       ├── errors/             # Typed error classes
│       ├── lib/                # Redis, logger, email, slotEngine
│       ├── middleware/         # Auth, RBAC, tenant, rate limit, idempotency
│       ├── models/             # Mongoose schemas + indexes
│       ├── repositories/       # Tenant-scoped data access
│       ├── routes/             # Express route definitions
│       ├── schemas/            # Zod validation schemas
│       ├── scripts/            # Seed script
│       ├── services/           # Business logic
│       ├── types/              # Shared types (roles, Express augments)
│       ├── utils/              # Async handler, formatters
│       ├── app.ts              # Express app factory
│       └── index.ts            # Server bootstrap
│
├── docs/
│   └── adr/                    # Architecture Decision Records
│       ├── 001-tech-stack.md
│       ├── 002-auth-strategy.md
│       ├── 003-multitenancy-strategy.md
│       ├── 004-availability-model.md
│       ├── 005-concurrency-strategy.md
│       ├── 006-rate-limiting.md
│       └── 007-notification-delivery.md
│
├── docker-compose.yml          # MongoDB replica set + Redis
├── CHANGELOG.md                # Version history
└── README.md                   # You are here
```

---

## Architecture Decision Records

| ADR | Title | Key Decision |
|---|---|---|
| [001](docs/adr/001-tech-stack.md) | Tech Stack | Node.js + TypeScript + Express + MongoDB + Redis |
| [002](docs/adr/002-auth-strategy.md) | Auth Strategy | JWT access+refresh with sha256-hashed rotation |
| [003](docs/adr/003-multitenancy-strategy.md) | Multi-Tenancy | Shared database, tenant-scoped queries at repo layer |
| [004](docs/adr/004-availability-model.md) | Availability Model | Local time storage with IANA timezone |
| [005](docs/adr/005-concurrency-strategy.md) | Concurrency | Unique compound index over pessimistic/optimistic locks |
| [006](docs/adr/006-rate-limiting.md) | Rate Limiting | Fixed-window Redis counter with graceful degradation |
| [007](docs/adr/007-notification-delivery.md) | Notifications | Fire-and-forget email with documented queue upgrade path |

---

## What I'd Do Differently in Production

This section demonstrates awareness of production concerns that were **intentionally** scoped out:

| Concern | Portfolio Choice | Production Alternative |
|---|---|---|
| Email delivery | Fire-and-forget | BullMQ/SQS with dead-letter queue |
| Rate limiting | Fixed window | Sliding window with token bucket |
| Session storage | MongoDB + Redis cache | Dedicated session store (Redis Cluster) |
| Secrets management | `.env` file | AWS Secrets Manager / Vault |
| Horizontal scaling | Single process | PM2 cluster + shared-nothing state |
| Monitoring | Pino logs | OpenTelemetry traces + Prometheus metrics |
| CI/CD | Manual Docker Compose | GitHub Actions → ECR → ECS/k8s |
| Multi-region | Single DB | MongoDB Atlas Global Clusters |

---

## License

MIT
