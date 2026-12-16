# syntax=docker/dockerfile:1.7
# ==============================================================================
# Fractal Elliott Intelligence (FEI) — Multi-Stage Production Dockerfile
# Optimized for:
#  - Smallest possible Alpine runtime image (bundled ESM server + static dist)
#  - BuildKit layer caching (--mount=type=cache)
#  - Zero dev/test/TypeScript compiler bloat in production layer
#  - Non-root execution (UID 1000 node), tini PID 1, native Node fetch healthcheck
# ==============================================================================

ARG NODE_VERSION=22-alpine

# ------------------------------------------------------------------------------
# Stage 1: Base Runtime Environment
# ------------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS base
WORKDIR /app
ENV TZ=UTC

# Install tini for proper PID 1 signal forwarding (SIGTERM/SIGINT) & zombie reaping
RUN apk add --no-cache tini

# ------------------------------------------------------------------------------
# Stage 2: Full Dependencies (Dev + Prod) for Building & Development Target
# ------------------------------------------------------------------------------
FROM base AS deps
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    if [ -f package-lock.json ]; then \
      npm ci --no-audit --no-fund; \
    else \
      npm install --no-audit --no-fund; \
    fi

# ------------------------------------------------------------------------------
# Stage 3: Development Target (used by `docker compose --profile dev up`)
# ------------------------------------------------------------------------------
FROM deps AS development
ENV NODE_ENV=development \
    PORT=3000
COPY . .
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["npm", "run", "dev"]

# ------------------------------------------------------------------------------
# Stage 4: Production Builder (Vite SPA + Minified esbuild ESM Server & MCP)
# ------------------------------------------------------------------------------
FROM deps AS builder
COPY . .

# 1. Type-check and compile Vite frontend into /app/dist
RUN npm run lint && npm run build

# 2. Bundle Express server & standalone MCP stdio server into lean ESM files
#    Note: Placed in /app/server.mjs so path.resolve(__dirname, 'dist') resolves /app/dist
RUN npx esbuild server.ts \
      --bundle \
      --platform=node \
      --target=node22 \
      --format=esm \
      --packages=external \
      --minify \
      --sourcemap \
      --tree-shaking=true \
      --outfile=server.mjs && \
    npx esbuild mcp-server.ts \
      --bundle \
      --platform=node \
      --target=node22 \
      --format=esm \
      --packages=external \
      --minify \
      --tree-shaking=true \
      --outfile=mcp-server.mjs

# ------------------------------------------------------------------------------
# Stage 5: Production-Only Dependencies (pruned node_modules)
# ------------------------------------------------------------------------------
FROM base AS prod-deps
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    if [ -f package-lock.json ]; then \
      npm ci --omit=dev --no-audit --no-fund; \
    else \
      npm install --omit=dev --no-audit --no-fund; \
    fi && \
    npm cache clean --force

# ------------------------------------------------------------------------------
# Stage 6: Minimal Hardened Production Runner
# ------------------------------------------------------------------------------
FROM base AS runner

ARG APP_VERSION=1.0.0
ARG VCS_REF=unknown
ARG BUILD_DATE=unknown

LABEL org.opencontainers.image.title="Fractal Elliott Intelligence" \
      org.opencontainers.image.description="Multi-timeframe Fractal Elliott Wave Studio, AI Forecaster & MCP Server" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.licenses="Apache-2.0"

ENV NODE_ENV=production \
    PORT=3000 \
    NODE_OPTIONS="--enable-source-maps --max-old-space-size=512"

# Copy only runtime artifacts with non-root ownership
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder   --chown=node:node /app/package.json ./package.json
COPY --from=builder   --chown=node:node /app/metadata.json ./metadata.json
COPY --from=builder   --chown=node:node /app/dist ./dist
COPY --from=builder   --chown=node:node /app/server.mjs ./server.mjs
COPY --from=builder   --chown=node:node /app/server.mjs.map ./server.mjs.map
COPY --from=builder   --chown=node:node /app/mcp-server.mjs ./mcp-server.mjs

# Drop root privileges
USER node

EXPOSE 3000

# Zero-dependency healthcheck using Node 22 native fetch
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.mjs"]
