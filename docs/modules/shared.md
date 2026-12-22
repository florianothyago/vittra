---
tags: [fechou, module-spec, shared, infrastructure, civil-time, serializable]
created: 2026-10-19
updated: 2026-10-29
status: vigente
---

# Module Spec: `src/shared` (Fundação Técnica Transversal)

> **Objetivo deste documento:** Especificar os utilitários puramente técnicos de `src/shared/` que são compartilhados pelos 6 subdomínios de negócio (`identidade`, `catalogo`, `clientes`, `agenda`, `financeiro`, `comunicacao`), garantindo que nenhuma regra de negócio vaze para esta pasta.

---

## 1. Estrutura de Arquivos Alvo (`To-Be`)

```text
src/shared/
├── db/
│   └── client.ts                  # Singleton PrismaClient
├── serializable-retry/
│   └── with-serializable-tx.ts    # Wrapper obrigatório que une retry (P2034/40001) + IsolationLevel.Serializable
├── civil-time/
│   └── agenda-time.ts             # Funções puras de horário civil UTC wall-clock (dia e mês)
├── events/
│   └── domain-events.ts           # Contratos tipados de eventos entre módulos (Agenda/Financeiro -> Comunicacao)
├── errors/
│   └── domain-errors.ts           # Hierarquia de erros tipados (DomainError, NotFoundError, ForbiddenTenantError, ConflictError)
└── http/
    ├── tenant-context.ts          # Extrator de x-salon-id, x-user-id, x-user-role, x-profissional-id
    ├── error-mapper.ts            # Tradutor determinístico de DomainError -> NextResponse JSON
    └── rate-limit.ts              # Rate limiter para rotas públicas
```

---

## 2. Contratos Técnicos Obrigatórios

### 2.1. `withSerializableTx` (`src/shared/serializable-retry/with-serializable-tx.ts`)
Resolve definitivamente o bug onde `withSerializableRetry` era chamado sem `IsolationLevel.Serializable`:
```typescript
import { Prisma, PrismaClient } from '@prisma/client'
import { db } from '../db/client'
import { withSerializableRetry } from '@/lib/prisma-retry'

export type PrismaTx = Prisma.TransactionClient

export async function withSerializableTx<T>(
  fn: (tx: PrismaTx) => Promise<T>,
  client: PrismaClient = db
): Promise<T> {
  return withSerializableRetry(() =>
    client.$transaction(fn, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    })
  )
}
```

### 2.2. `civil-time` (`src/shared/civil-time/agenda-time.ts`)
Expõe helpers determinísticos em UTC wall-clock (`RNF-TIM-001`):
- `parseCivilDateRangeUTC(dateStr: string): { start: Date; end: Date }` — retorna `[YYYY-MM-DDT00:00:00.000Z, nextDayT00:00:00.000Z)`.
- `parseCivilMonthRangeUTC(mes: number, ano: number): { start: Date; end: Date }` — retorna `[YYYY-MM-01T00:00:00.000Z, nextMonth-01T00:00:00.000Z)`.
- `daysBetweenCivilDatesUTC(a: Date, b: Date): number` — usado por `RetentionPolicy` (`clientes`) e `MessageEligibilityPolicy` (`comunicacao`).

### 2.3. Hierarquia de Erros (`src/shared/errors/domain-errors.ts`)
| Classe de Erro | HTTP Status Mapeado | Quando Usar |
| :--- | :--- | :--- |
| `ValidationError` | `400 Bad Request` | Payload inválido, soma de régua $\neq 100\%$, valor negativo. |
| `UnauthorizedError` | `401 Unauthorized` | Sessão ausente, token expirado ou token de convite usado como sessão. |
| `ForbiddenTenantError` | `403 Forbidden` | Tentativa cross-tenant (`salonId` divergente) ou profissional tentando alterar atendimento de outra profissional (`DEC-021`). |
| `NotFoundError` | `404 Not Found` | Entidade não encontrada ou inativa (`ativo: false`) no `salonId`. |
| `SlotConflictError` / `ConflictError` | `409 Conflict` | Colisão de horário na agenda, bloqueio sobreposto ou atendimento já fechado. |
| `BusinessRuleError` | `422 Unprocessable Entity` | Violação de regra de negócio (ex.: tentativa de estornar transação já estornada ou disparo bloqueado por `BR-CRM-004`). |

### 2.4. `getRequestTenantContext` (`src/shared/http/tenant-context.ts`)
Extrai e valida os headers injetados pelo `src/proxy.ts`:
```typescript
export interface TenantRequestContext {
  salonId: string
  userId: string
  role: 'gestor' | 'profissional'
  profissionalId?: string
}
```
Se `x-salon-id` ou `x-user-role` estiverem ausentes em rota privada, lança `UnauthorizedError` (`401`).


### 2.5. Observabilidade PostHog (THY-5)

A captura se restringe a sessões do salão e da equipe validadas pelo proxy. O navegador inicia o SDK apenas no layout raiz da área logada. Login, convite, reserva, reagendamento e Minha Reserva usam outro layout raiz. Ao cruzar essas áreas, o Next.js carrega um novo documento e o gravador da área logada não acompanha a navegação.

O envio de erros do servidor exige o contexto de sessão injetado pelo proxy. Em rotas públicas, onde o proxy remove esse contexto, e em erros fora do contexto de requisição, a captura é descartada. Erros enviados levam nome seguro, código Prisma quando disponível, frames da pilha e metadados estáticos. O gancho do Next valida os cabeçalhos do próprio request. Mensagens e valores do erro, parâmetros e caminho concreto ficam fora do evento. No navegador, a captura do erro global só carrega o SDK se o documento logado já iniciou a observabilidade.

### 2.6. Eventos de produto (THY-33)

- `onboarding_step_completed`: navegador logado, após salvar uma etapa ainda pendente no estado carregado. A propriedade `step` é o número exibido da etapa.
- `user_logged_in` e `account_registered`: servidor, após autenticação ou cadastro bem-sucedido. Usam o ID interno da conta como `distinct_id`.
- `invite_accepted` (THY-48): servidor, após a profissional ou a recepcionista aceitar o convite e a conta ser criada. Usa o ID interno da conta como `distinct_id` e não leva outras propriedades. Convite inválido ou já usado e redefinição de senha não geram evento.
- `public_booking_created` e `public_waitlist_joined`: servidor, após criar a reserva ou a entrada na lista. A única propriedade de produto é `salon_id`. Cada evento recebe um identificador aleatório e `process_person_profile: false` no SDK. Recibo reaproveitado e posição já existente não geram outra ocorrência.

O envio de produto no servidor é imediato dentro de `after()` e independente do resultado do atendimento. Falhas no PostHog não impedem a operação. Os eventos públicos não usam o SDK no navegador.

## Emenda de execução DA-01.A — 2026-10-19

A aprovação posterior do Thyago antecipa `DomainEventOutbox` e `IdempotentOperation` para REM-001E. Negócio, recibo e evento persistem atomicamente; falha local impede commit. Worker e integração externa ficam WP-006, sempre após commit; falha externa não reverte negócio. `MensagemDisparo` é registro do consumidor, separado da Outbox genérica. Exemplos anteriores de emissão só em memória e chave de alteração baseada apenas no horário são históricos e substituídos por identidade estável de operação/ocorrência. Eventos e recibos não recebem TTL universal; política de validade da comunicação pertence ao consumidor. Valores monetários nos JSON são centavos BRL, preservados pelo adaptador. Contrato e provas: `docs/specs/transactions/REM-001E.md` e `tests/integration/outbox.test.ts`.

## Implementação da Outbox transacional — REM-001E

`executeOperation` autentica/autorização ocorre antes do replay, vincula recibo a `salonId`, escopo e ator, exige resultado até em sucesso sem alteração e grava negócio/recibo/eventos no mesmo `Serializable`. IDs de evento derivam da operação e índice. Campos Prisma `Json` ficam opacos no adaptador monetário; JSON usa centavos BRL. `DomainEventOutbox` é fato durável sem TTL e não executa efeitos externos. E-01..E-14 aplicáveis à fundação estão comprovados em `src/shared/events/__tests__/outbox.test.ts` e `tests/integration/outbox.test.ts`; produtores reais e consumidor têm provas adicionais em suas waves.

## Extensão v3 (2026-10-29, proposta; ainda não implementada)

Fonte: [Business-Rules](../product/Business-Rules.md) 1.4–1.6, [PRD](../product/PRD.md) § 3.7, ADRs DEC-026..030 (propostas). Telas em [INVENTORY-V3](../prototypes/ui-exploration-20261028/INVENTORY-V3.md); rotas em [API-CONTRACTS](../specs/mvp-v3/API-CONTRACTS.md) § v3. Campos de schema abaixo são propostas para a spec de backend; migração só no pacote do marco.

### Regras e requisitos
`DEC-030` (canal ao vivo), `RNF-LIVE-001`, `BR-AGE-013` (fuso por salão em `civil-time`).

### Peças novas
- `src/app/api/eventos/route.ts` (SSE, runtime Node, sem cache) lendo `DomainEventOutbox` por cursor do salão, filtrando tipos por papel.
- `src/shared/civil-time`: conversões com fuso IANA do salão (`@date-fns/tz`), mantendo a convenção legada na leitura até a migração de D-01.
- `src/features/shared/live/` (cliente): `EventSource` único por aba, mapa `event-keys.ts`, fallback de 30 s.
- `src/features/shared/query/`: provider do TanStack Query, fábrica de chaves `qk`, adaptador para `ReadState`.

### Testes obrigatórios
Rota de eventos (sessão, tenant, papel, `Last-Event-ID`), mapa evento → chaves, conversões de fuso nas viradas de horário de verão históricas.
