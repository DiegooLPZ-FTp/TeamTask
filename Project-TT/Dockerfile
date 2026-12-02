FROM node:22-bookworm-slim AS base

WORKDIR /app

COPY package*.json ./

FROM base AS test

RUN npm ci

COPY . .

FROM base AS production

ENV NODE_ENV=production

RUN npm ci --omit=dev && npm cache clean --force

# Sólo el código de la aplicación: sin pruebas, scripts ni archivos .env.
COPY --chown=node:node src ./src
COPY --chown=node:node frontend ./frontend

USER node

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
