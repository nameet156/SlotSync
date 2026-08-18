# ADR-001: Technology Stack Selection

## Status
Accepted

## Context
This is the second portfolio project, following a LIMS system built with the MERN stack (plain JavaScript). The goal is to demonstrate a **different set of backend skills**: multi-tenancy, concurrency correctness, and role-based access control.

Key constraints:
- Must be portfolio-ready (clean architecture, well-documented)
- Should complement, not duplicate, skills shown in the LIMS project
- Needs to support MongoDB transactions (concurrency guarantee for bookings)
- Needs a distributed rate limiter and cache layer

## Decision

| Component | Choice | Rationale |
|-----------|--------|-----------|
| Language | TypeScript | Demonstrates type safety skills distinct from the plain JS LIMS project. Catches errors at compile time, improves maintainability. |
| Runtime | Node.js 20 LTS | Stable, widely adopted, good MongoDB driver support. |
| Framework | Express | Mature, minimal, well-understood. Keeps focus on architecture over framework magic. |
| Database | MongoDB 7 (shared, tenant-scoped) | Consistent with LIMS for reviewer comparison. Replica set enables transactions for booking concurrency. |
| Cache/Locks | Redis | Industry-standard for rate limiting and distributed caching. Lightweight, fast. |
| Auth | JWT + bcrypt | Stateless auth with refresh token rotation. bcrypt for password hashing. |
| Validation | Zod | TypeScript-native schema validation. Better DX than Joi for TS projects. |
| Timezone | Luxon | Robust IANA timezone support, immutable DateTime objects, better API than date-fns-tz for recurring schedule math. |
| Logging | Pino | Structured JSON logging, fastest Node.js logger, built-in request ID support. |
| Testing | Jest + Supertest + mongodb-memory-server | Full integration testing with in-memory MongoDB replica set. |
| Containerization | Docker Compose | One-command setup for reviewers. MongoDB replica set + Redis + API + client. |

## Consequences

### Positive
- TypeScript catches a class of bugs at compile time that the LIMS project couldn't
- MongoDB replica set enables transactions for the booking engine concurrency guarantee
- Redis provides a production-grade rate limiting solution
- Docker Compose makes the project instantly reproducible

### Negative
- TypeScript adds build complexity (compilation step, type definitions)
- MongoDB replica set adds operational complexity (even locally via Docker)
- More moving parts (Redis) means more configuration and potential failure points

### Neutral
- Choosing Express over a more opinionated framework (NestJS, Fastify) keeps the architecture decisions visible and deliberate — but requires more manual wiring
