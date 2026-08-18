# SlotSync

> A multi-tenant SaaS booking and scheduling system built to demonstrate backend engineering skills: multi-tenancy, concurrency correctness, and role-based access control.

**⚠️ This project is under active development. Full documentation will be available in Phase 5.**

## Quick Start

```bash
git clone <repo-url>
cd slotsync
cp .env.example .env
docker-compose up --build
```

The API will be available at `http://localhost:3000/api/health`.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Runtime | Node.js 20 + TypeScript |
| Framework | Express |
| Database | MongoDB (replica set) |
| Cache/Locks | Redis |
| Auth | JWT + bcrypt |
| Validation | Zod |
| Testing | Jest + Supertest + mongodb-memory-server |
| API Docs | OpenAPI 3.0 + Swagger UI |
| Containerization | Docker + Docker Compose |

## Project Status

- [x] Phase 0: Scaffolding
- [ ] Phase 1: Auth, Tenancy, RBAC
- [ ] Phase 2: Core Domain CRUD
- [ ] Phase 3: Booking Engine
- [ ] Phase 4: Notifications, Rate Limiting, Idempotency
- [ ] Phase 5: Docs & Polish
