# ADR-001: Modular monolith over microservices

## Status
Accepted

## Context
Pulse needs a backend API, a background monitoring worker, a frontend, and a database. The OpenTelemetry Demo reference shows a rich microservices stack, but that introduces operational complexity (service discovery, inter-service networking, multiple databases) disproportionate to the MVP.

## Decision
Use a modular monolith: a single codebase with three runtimes (FastAPI API, worker, React frontend) sharing one PostgreSQL database. The worker is a separate container/process for isolation and independent scaling, but shares the API image and database.

## Consequences
- Simple deployment (Docker Compose locally, two ECS services in production).
- Easy transactions and foreign-key integrity across monitors/checks/incidents.
- Can extract the worker into its own service later if check volume demands it.
- Slightly less fault isolation than full microservices; accepted for MVP.
