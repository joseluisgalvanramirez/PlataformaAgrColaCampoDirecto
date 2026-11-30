# ----------------------------------------------------------------------
# Imagen de la API CampoBodega (Producción)
# Multi-stage: build con node, runtime con usuario no-root
# ----------------------------------------------------------------------
FROM node:22-alpine AS deps
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM deps AS build
COPY . .
RUN pnpm build

FROM node:22-alpine AS runtime
RUN corepack enable \
    && addgroup --system --gid 1000 nodejs \
    && adduser --system --uid 1000 nodejs
WORKDIR /app
ENV NODE_ENV=production
USER nodejs
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist         ./dist
COPY --from=build /app/db            ./db
COPY --from=build /app/package.json  ./package.json
EXPOSE 3001
# Ejecutar migraciones al arrancar, luego iniciar la API
CMD ["sh", "-c", "node dist/db/migrate.js && node dist/index.js"]
