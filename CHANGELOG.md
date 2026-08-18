# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-08-18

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
