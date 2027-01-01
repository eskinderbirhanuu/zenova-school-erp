FROM node:20-alpine AS deps
WORKDIR /app
# SECURITY (A-24): build from the committed lockfile (npm ci fails if it is out of sync).
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:20-alpine AS builder
WORKDIR /app
# Baked into the client bundle at build time. In production the UI is served
# through the same origin as the API, so the default is the relative path;
# without this the bundle falls back to http://localhost:8001/api/v1 and every
# browser reports "Cannot reach the Control Center server".
ARG NEXT_PUBLIC_API_URL=/api/v1
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# Build identity (shown as the build stamp in the UI: v<version> · <sha7> · <time>).
ARG CC_VERSION=1.2.0
ARG GIT_SHA=
ARG BUILD_TIME=
ENV NEXT_PUBLIC_CC_VERSION=$CC_VERSION
ENV NEXT_PUBLIC_GIT_SHA=$GIT_SHA
ENV NEXT_PUBLIC_BUILD_TIME=$BUILD_TIME
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# A fresh git clone has no public/ (git does not track empty directories), but
# the runtime stage copies it.
RUN mkdir -p public && npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV HOSTNAME=0.0.0.0
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
# Static assets (bundled fonts and icons). Next's standalone output does not copy
# public/ by itself, so without this line /fonts/inter-latin.woff2 would 404.
COPY --from=builder /app/public ./public
# SECURITY (F-09): run as a non-root user. The app code stays root-owned (read-only to it);
# only the Next.js cache directory is writable.
RUN addgroup -S zenova && adduser -S -G zenova zenova \
    && mkdir -p /app/.next/cache && chown zenova:zenova /app/.next /app/.next/cache
USER zenova
EXPOSE 3001
CMD ["node", "server.js"]
