# Build from the repository root: docker build -f apps/server/Dockerfile .
FROM node:24-slim

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/filters/package.json packages/filters/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @safespace/server --include-workspace-root --omit=dev --foreground-scripts

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/filters packages/filters
COPY apps/server apps/server

USER node
EXPOSE 4000
# Migrations run on start (they are idempotent and guarded by an advisory lock).
CMD ["npm", "run", "start", "-w", "@safespace/server"]
