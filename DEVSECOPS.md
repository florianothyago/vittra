# DEVSECOPS.md — Segurança, Infraestrutura e Gates de Operação (Fechou)

> **Objetivo deste documento:** Definir os controles de segurança em runtime, proteção multi-tenant, requisitos transacionais de banco de dados, variáveis de ambiente e gates obrigatórios de integração e deploy do **Fechou**.

---

## 1. Gestão de Sessão, Convites e Autenticação (`identidade`)

### 1.1. Obrigatoriedade de `JWT_SECRET` em Produção
- Em produção (`NODE_ENV === 'production'`), a variável `JWT_SECRET` é **estritamente obrigatória**.
- Em [`src/lib/auth.ts`](src/lib/auth.ts), `jwtSecret()` aplica `.trim()` e interrompe imediatamente o processo caso a variável esteja ausente ou vazia (`Error: JWT_SECRET must be configured in production`).
- O segredo de fallback (`fechou-development-only-secret`) é restrito exclusivamente a ambientes locais/teste (`NODE_ENV !== 'production'`).

### 1.2. Flags de Segurança do Cookie de Sessão (`fechou-session`)
- `httpOnly: true` — bloqueia leitura via JavaScript no navegador (mitigação XSS).
- `secure: process.env.NODE_ENV === 'production'` — tráfego exclusivo via HTTPS em produção.
- `sameSite: 'lax'` — proteção contra CSRF em navegação cross-site.
- `maxAge: 7 dias` — expiração explícita alinhada ao claim `exp` do JWT HS256.

### 1.3. Isolamento entre Token de Sessão e Token de Convite (`DEC-023` / `DEC-024`)
- O fluxo de convite de profissional (`POST /api/profissionais/convite` e `/api/auth/aceitar-convite`) emite um token temporário para definição de senha no primeiro acesso.
- **Regra de segurança:** Tokens de convite devem possuir propósito explícito (`purpose: 'invite'`) distinto de tokens de sessão (`purpose: 'session'`), impedindo que um token de convite seja reutilizado diretamente no cookie `fechou-session` sem concluir o cadastro de credencial ativa.
- Profissionais inativadas (`ativo = false`) não podem autenticar nem aceitar convites pendentes.

---

## 2. Fronteira de Autorização e Isolamento Multi-Tenant

### 2.1. Sanitização de Cabeçalhos Internos (Anti-Spoofing)
- O [`src/middleware.ts`](src/middleware.ts) remove preventivamente de **todas** as requisições (públicas ou protegidas) os cabeçalhos internos:
  - `x-salon-id`
  - `x-user-id`
  - `x-user-email`
  - `x-profissional-id`
  - `x-user-role`
- Somente após validar a assinatura do JWT e conferir a allowlist fechada em [`src/lib/authz.ts`](src/lib/authz.ts) (por caminho, método HTTP e papel `gestor` | `profissional`), o middleware recria esses cabeçalhos a partir das claims verificadas.

### 2.2. Isolamento Multi-Tenant na Camada de Persistência (`BR-TEN-001`, `BR-TEN-002`)
- Como não há Row-Level Security (RLS) ativa no PostgreSQL, a camada de aplicação/repositório é a barreira de isolamento entre salões (`Salon`).
- **Regra de repositório (`DEC-024`):** Todo método de leitura, escrita ou vínculo entre entidades (`Servico`, `Adicional`, `Profissional`, `Cliente`, `ReguaComissao`, `Agendamento`, `SaldoProfissional`, `Ledger`) deve receber `salonId` obrigatório e validar que **todas as entidades relacionadas** pertencem ao mesmo `salonId` (ex.: validar tanto `servicoId` quanto `adicionalId` em vínculos de upsell).

---

## 3. Integridade Financeira e Concorrência no PostgreSQL

### 3.1. Persistência Monetária em Inteiros
- Valores monetários são armazenados no PostgreSQL como inteiros em **centavos** e percentuais em **basis points** (`100% = 10000`), convertidos pelo adaptador em [`src/lib/db.ts`](src/lib/db.ts).
- Constraints SQL versionadas em [`20260804224000_financial_integrity_constraints`](prisma/migrations/20260804224000_financial_integrity_constraints/migration.sql) bloqueiam no banco preços negativos, percentuais fora de `0..10000` e `saldo_a_pagar < 0`.

### 3.2. Transações `Serializable` Obrigatórias
- Toda mutação sujeita a condição de corrida (criação/reagendamento de agendamento, criação de bloqueio, fechamento de atendimento e pagamento de saldo profissional) deve executar dentro de:
  ```typescript
  withSerializableRetry(() =>
    db.$transaction(
      async (tx) => { /* ... */ },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  )
  ```
- Omitir `{ isolationLevel: Prisma.TransactionIsolationLevel.Serializable }` degrada a transação para `READ COMMITTED` e invalida a proteção de retry de serialização (`P2034` / SQLSTATE `40001`).

---

## 4. Build, Proxy Reverso e Healthcheck

- **Build Standalone:** [`next.config.ts`](next.config.ts) usa `output: "standalone"`.
- **Proxy Reverso:** O Coolify termina o TLS e encaminha tráfego ao serviço `app` na porta interna `3000`. Preserve o IP real na cadeia confiável do proxy, conforme a [ficha de ambiente](docs/specs/mvp-v3/operations/PILOT-ENVIRONMENT.md).
- **Healthcheck (`GET /api/health`):** Executa `SELECT 1` no PostgreSQL, retornando `200 {"status":"ok","database":"ok"}` quando operacional ou `503 {"status":"degraded","database":"error"}` quando o banco está inacessível. Em produção, se `SUPABASE_URL` ou `SUPABASE_SERVICE_ROLE_KEY` faltar, retorna `503 {"status":"degraded","database":"ok","storage":"error"}` e registra os nomes ausentes no servidor; não verifica conectividade nem buckets. Com `FECHOU_STORAGE_MODE=disco`, exige que a pasta `FECHOU_FOTOS_DIR` exista e aceite gravação.

### Variáveis de Ambiente de Produção

| Variável | Obrigatória | Descrição | Exemplo |
| :--- | :---: | :--- | :--- |
| `JWT_SECRET` | Sim | Chave de 32+ bytes para assinatura JWT HS256 | `openssl rand -base64 32` |
| `NODE_ENV` | Sim | Ambiente de execução | `production` |
| `DATABASE_URL` | Sim | Connection string da aplicação (pooler compatível) | `postgresql://user:pass@pooler/fechou?sslmode=require` |
| `DIRECT_URL` | Sim | Connection string direta para Prisma Migrate | `postgresql://user:pass@direct/fechou?sslmode=require` |

---

## 5. Gates de Qualidade, Integração e Release (`DEC-001` / `DEC-002` do Vault)

Aprovação local de build/testes mockados **não equivale a prontidão produtiva**.

### 5.1. Gate Local e CI Estático
```sh
npm ci
npm run db:generate
npm run lint
npx tsc --noEmit
npm test
npm run build
```

### 5.2. Gate de Integração com PostgreSQL Real (Docker / CI)
Definido em [`docker-compose.postgres.yml`](docker-compose.postgres.yml) e executado no job `integration` de [`.github/workflows/ci.yml`](.github/workflows/ci.yml):
```sh
npm run db:integration:up
npm run db:integration:verify
npm run db:integration:migrate
npm run db:integration:status
npm run test:integration
npm run db:integration:down
```

### 5.3. Gate de Deploy em Produção
Aplicar apenas migrations versionadas após backup verificado:
```sh
npm run db:status
npm run db:migrate:deploy
curl -fsS https://SEU_HOST/api/health
```
> **Atenção:** `db:push` e `db:reset` são proibidos em ambientes compartilhados ou produtivos.

O ambiente de integração desta versão usa `127.0.0.1:55434/fechou_waves`; o E2E usa `127.0.0.1:55435/fechou_e2e`. A instância histórica 55433 foi preservada; o runner valida container e conexão antes das escritas e preserva o `.env` remoto. O CI usa seu serviço PostgreSQL isolado com `test:integration:ci`. Veja [Local-Database.md](docs/Local-Database.md).
