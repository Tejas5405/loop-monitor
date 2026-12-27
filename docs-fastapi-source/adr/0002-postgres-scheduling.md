# ADR-002: PostgreSQL-leased scheduling (no SQS at MVP)

## Status
Accepted

## Context
The monitoring worker must claim due jobs safely across multiple instances. Options: Redis/BullMQ, AWS SQS, or PostgreSQL advisory locks / SKIP LOCKED.

## Decision
Use PostgreSQL `SELECT ... FOR UPDATE SKIP LOCKED` on the `monitors` table for job claiming. Provide a thin abstraction so SQS can be swapped in later without changing the worker core.

## Consequences
- No new infrastructure dependency (uses existing PostgreSQL).
- Correct concurrency via row-level locks.
- Limited to single database; fine for MVP. Future: SQS abstraction is in place.
