FROM node:22-bookworm-slim AS base

WORKDIR /app

COPY package*.json ./

FROM base AS test

RUN npm ci

COPY . .

FROM base AS production

ENV NODE_ENV=production

RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node src ./src
COPY --chown=node:node frontend ./frontend

USER node

EXPOSE 3000

CMD ["node", "src/server.js"]
