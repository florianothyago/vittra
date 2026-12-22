# Node 22.22.0 atende ao mínimo do posthog-node travado no lockfile.
FROM node:22.22.0-bookworm-slim AS base
# O Prisma precisa das bibliotecas criptográficas do OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Ferramentas de migração e operação compartilham só as dependências de produção.
FROM base AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY prisma/ ./prisma/
RUN ./node_modules/.bin/prisma generate

FROM prod-deps AS migrate
ENV NODE_ENV=production
USER node
CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]

FROM oven/bun:1.3.10 AS bun
FROM prod-deps AS ops
ENV NODE_ENV=production
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
COPY tsconfig.json ./
COPY src/ ./src/
COPY scripts/ ./scripts/
# O volume novo herda o dono desta pasta, e app e ops gravam como node.
RUN mkdir -p /data/fotos && chown node:node /data/fotos
USER node
CMD ["bun", "run", "scripts/communication-worker.ts"]

# Construção: gera o cliente Prisma e compila o app independente.
FROM deps AS build
# PostHog: as NEXT_PUBLIC_* são embutidas no código durante o build; sem elas o PostHog fica desligado.
ARG NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=""
ARG NEXT_PUBLIC_POSTHOG_HOST=""
ARG POSTHOG_PROJECT_ID=""
ENV NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=$NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN \
    NEXT_PUBLIC_POSTHOG_HOST=$NEXT_PUBLIC_POSTHOG_HOST \
    POSTHOG_PROJECT_ID=$POSTHOG_PROJECT_ID
COPY . .
RUN npx prisma generate
# Source maps (opcional): a chave pessoal do PostHog entra como segredo do BuildKit, não como ARG,
# para não ficar gravada no histórico da imagem. Só com ela o pacote de upload é instalado.
RUN --mount=type=secret,id=posthog_api_key \
    POSTHOG_API_KEY="$(cat /run/secrets/posthog_api_key 2>/dev/null || true)"; \
    if [ -n "$POSTHOG_API_KEY" ] && [ -n "$POSTHOG_PROJECT_ID" ]; then \
      npm install --no-save --no-audit --no-fund @posthog/nextjs-config@1.12.2 || exit $?; \
    fi; \
    POSTHOG_API_KEY="$POSTHOG_API_KEY" npm run build

# Execução: copia só o app compilado e usa um usuário sem privilégios de administrador.
FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
RUN mkdir -p /data/fotos && chown node:node /data/fotos
USER node
EXPOSE 3000
CMD ["node", "server.js"]
