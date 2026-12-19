FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
WORKDIR /app

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM dependencies AS build
COPY . .
RUN pnpm build

FROM base AS production-dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup --system --gid 1001 campus && adduser --system --uid 1001 --ingroup campus campus
COPY --from=production-dependencies --chown=campus:campus /app/node_modules ./node_modules
COPY --from=build --chown=campus:campus /app/dist ./dist
COPY --from=build --chown=campus:campus /app/package.json ./package.json
RUN mkdir -p /app/uploads && chown -R campus:campus /app/uploads
USER campus
EXPOSE 4000
CMD ["sh", "-c", "node dist/server/scripts/migrate.js && node dist/server/scripts/seed.js && node dist/server/index.js"]
