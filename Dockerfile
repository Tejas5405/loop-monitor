# Multi-stage production Dockerfile for Loop (loop-monitor)
FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Create non-root runtime user
RUN addgroup -S loop && adduser -S loop -G loop \
    && chown -R loop:loop /app

COPY --from=builder --chown=loop:loop /app/package*.json ./
COPY --from=builder --chown=loop:loop /app/node_modules ./node_modules
COPY --from=builder --chown=loop:loop /app/dist ./dist
COPY --from=builder --chown=loop:loop /app/server.ts ./server.ts
COPY --from=builder --chown=loop:loop /app/server ./server
COPY --from=builder --chown=loop:loop /app/migrations ./migrations

USER loop
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["./node_modules/.bin/tsx", "server.ts"]
