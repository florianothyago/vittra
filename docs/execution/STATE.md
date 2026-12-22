---
title: Estado operacional do MVP
updated: 2026-12-22
status: current
lifecycle: active
knowledge_kind: fact
project: Fechou
---

# Estado operacional do MVP

> **Objetivo:** indicar a entrega atual e o próximo passo sem repetir execução já comprovada.

## Base e resultado

Base: `main` em `be74ac1` (2026-11-29), com as entregas de PostHog THY-5, THY-34 e THY-33 mescladas e Next.js `16.4.6` ativo (`793e3f3`). Antes disso, o merge `0fc7b45` consolidou a branch `codex/auditoria-mvp-20261106`: Lote 1 (`1b405b0`), Lote 2 (`5f839c3`), Lote 3 (`ce3d27a`) e Lote 4 (`dc55160`: `COR-07`, `UX-DECISIONS`, `UI-POLISH`, `AUD-FOLLOWUP`), comprovados com arquitetura, tipos, testes unitários, integração no PostgreSQL `55435` e E2E no Playwright. `CLAUDE.md` não rastreado preexistente preservado.

- **Lote 1 ([relatório](../quality/COR-LOTE-1-2026-11-06.md)):** Operação pai transacional no fechamento de caixa e na oferta da lista de espera; provas financeiras, calendário (`TMP-03`) e eventos independentes concluídas.
- **Lote 2 ([relatório](../quality/COR-LOTE-2-2026-11-07.md)):** Prontidão pública comercial e de agenda (`COR-01` / `AUD-02`), revogação imediata de sessão e escrita condicional de senha (`COR-04`) e revalidação contínua no canal SSE (`COR-05` / `EVT-05`).
- **Lote 3 ([relatório](../quality/COR-LOTE-3-2026-11-07.md)):** `DetalheAtendimento` sem observação/preço fictícios (`R$ 170`), com estados explícitos de carregamento/erro (`503`) + retentativa e confirmação operacional de cancelamento (`PUT /api/agenda/cancelar`); busca e agendamento de cliente existente pela recepção sem duplicar cadastro (`INT-04`); `/profissional` e `/profissional/ganhos` conectados aos dados reais da API e ao protocolo de recuperação (`command-intent`) sem dados fixos (`INT-05..06`).
- **Lote 4 ([relatório](../quality/COR-LOTE-4-2026-11-07.md)):** Acabamento visual responsivo de 320px sem overflow (`AUD-07`), card `Recebido hoje` restaurado na visão mobile da gestora (`AUD-08`), onboarding com "Pular por agora" em sessionStorage e equipe sem assistente (`UX-03`), fechamento de comanda no Início com confirmação em duas etapas (`UX-04`), revogação imediata HTTP 401 de sessão profissional e otimização de fuso civil IANA.
- **Verificação dos lotes (2026-11-07):** Arquitetura `21 PASS`; suíte unitária `1102 PASS / 140 SKIP / 0 FAIL` (170 arquivos); PostgreSQL `143 PASS / 0 FAIL` (19 arquivos); tipos/lint/plan `PASS`.
- **Limpeza Arquitetural e Higiene de Resíduos (2026-11-07):** Resíduos de Clean Architecture horizontal (`src/application`, `src/infrastructure`, `src/domain`) eliminados com sucesso; teste de motor de comissão realocado para `src/modules/financeiro/domain/comissao/__tests__/ComissionEngine.test.ts`; 5 features zumbis de frontend em inglês (`booking`, `catalog`, `identity`, `professional`, `crm`) podadas; documentação consolidada eliminando ponteiros redundantes (`docs/Current-State.md`, `docs/Decisions.md`, `docs/TAREFAS.md`); `bun.lock` desindexado e pastas vazias podadas, preservando integralmente o acervo de auditoria visual (`auditoria-20261104/`).

## Continuidade

- **CI em lotes (THY-10, 2026-12-01):** ajuste em revisão para manter apenas a checagem do plano nas PRs em rascunho e rodar a bateria completa na PR de integração ou avulsa marcada como pronta. Procedimento em [AGENTS.md](../../AGENTS.md#várias-prs-juntas-branch-de-integração).

- **Higiene (THY-64, 2026-12-01):** 38 dependências sem importação removidas, `jose` (antes instalada só via `next-auth`) declarada, e logo do login reduzido. Verificação local sobre `be74ac1` com a mudança: arquitetura, catraca de interface, tipos, lint, Vitest, `check:plan` e build aprovados; integração PostgreSQL e E2E não rodaram nesta etapa. As PRs #21 a #25 estavam abertas, fora desta base.
- **Pontas soltas do visual (Handoff #090, 2026-11-24):** `text-ink-3` #6B6E78 e tons `*-ink` AA para cores de estado, seed demo corrigido (régua em pontos-base, profissionais extras desativadas), `STATUS-TELAS` refeito e passo 4 do onboarding com pílulas. Pendente: regravar a baseline darwin do `test:visual` no Mac; janela de mensagem com modelos, meta do mês, "O que falta" e cartões de Clientes ficaram como funcionalidade futura.

- **PostHog (na `main`):** THY-5 no squash `6c05e7b` (PostHog só na área logada); THY-34 em `8410283` (frames e captura de erros de API autenticada); THY-33 em `be74ac1` (cinco eventos de produto e correção da duplicidade no onboarding). Validação de captura concluída em 2026-12-21: login, agendamento, replay mascarado e erro do navegador no staging, mais erro de servidor no Preview #37. A verificação do build Docker com source maps segue sem evidência nesta rodada. Veja o [handoff do aceite](HANDOFF.md#handoff--validação-do-posthog-no-staging-2026-12-21).
- **Importação do cadastro do salão (B-01, Handoff #088):** integrada à `main` em `6522f59`. As três planilhas passam por conferência e a gravação exige confirmação de host, banco, esquema e salão. O PostgreSQL descartável do slot 6 comprovou reaplicação sem duplicidades e reversão integral após falha. Consulte o [relatório de exemplo](../quality/IMPORTACAO-CADASTRO-DRY-RUN.md). A carga real depende de destino autorizado e da conferência da gestora.

- **L1 pré-VPS (2026-11-23):** D-01 (tela), D-05, D-09, D-10, L-01 e L-02 integrados no merge `beb67bd`; detalhes no handoff #089. Pendente: subtítulo truncado em Clientes.
- **L2 pré-VPS (2026-11-23):** D-01, D-03 e B-02 implementados e integrados no merge `77990b5`; detalhes e evidências no handoff #087. Pendente verificar Supabase e buckets reais na VPS.

- **Fundação do front-end (`UI-FUND`, na `main`):** `UI-FUND-01..04` concluídas, com evidências e aprovações na [fila](WORK-QUEUE.json). `npm run test:ui` é a catraca `UI-001..008` ([DEC-031](../adr/DEC-031-Metodo-de-Telas-Catraca-Ficha-e-Prova.md)); a linha de base vigente está em `src/__tests__/ui/design-system-baseline.json`. Next.js atualizado para `16.4.6`. `BR-PRO-004` aplicada na `UI-FUND-02`. Fora do aceite: dividir os arquivos acima de 400 linhas (`UI-004`).
- **Design System v3 Kit & Dashboards (Handoffs #079 e #080, 2026-11-22):** kit `src/components/v3/`, `/dev/kit` e dashboards reais (Visão Geral, Mês, Dia, Ganhos, Início da profissional, Clientes) **na `main`** via `florianothyago/kit-v3-gates`. Visão Geral com botão "Ver clientes para chamar →" e contraste AA (prop `contrast="aa"`). Desde o handoff #090 o token `text-ink-3` global também passa AA (#6B6E78). Baseline visual do `/dev/kit` regravada com aprovação de Thyago. Adiado: refatoração de `Início` (`src/features/inicio/`), `Agenda` (`src/features/agenda/`), `NextClientCard` no início da profissional e `vitest-axe`.

- **Fotos no disco da VPS (THY-71, 2026-12-22):** implementado conforme a [DEC-033](../adr/DEC-033-Fotos-no-Disco-da-VPS.md), que substitui o local definido no item abaixo. Falta ligar no staging e provar lá.
- **Fotos no Supabase Storage (`STORAGE`, Handoff #081, 2026-11-22):** adaptador real **na `main`** via `florianothyago/storage-fotos`. Bucket público `servicos`, lixeira privada `servicos-lixeira` no mesmo caminho, desfazer em até 30 dias, expurgo por `scripts/expurgar-fotos-removidas.ts`; fallback em memória sem config. Falta na implantação (OPS-03): criar os dois buckets no ambiente final e agendar o expurgo na VPS.
- **Docker local (Handoff #082, 2026-11-22):** `compose.local.yaml` com app, Postgres, Evolution API e n8n isolados no projeto `fechou-local` ([guia](../reference/DOCKER-LOCAL.md)); configuração da VPS (domínio, HTTPS, proxy, backup, segredos, agendamentos) fica para a implantação.
- **Banco de teste por worker (Handoff #083, 2026-11-22):** `FECHOU_TEST_SLOT=1..9` dá banco (55441–55449) e app (3111–3119) de teste próprios; sem a variável continua 55435/3101. Workers em paralelo usam slots diferentes.
- **WA-PILOT fase 1 (Handoff #086, 2026-11-23):** integrada à `main` em `c2e7cd1`. O adaptador Evolution devolve o identificador do recibo e a finalização usa a coluna existente. A [DEC-032](../adr/DEC-032-WhatsApp-via-Evolution-API.md) atribui o envio direto ao Fechou e o fluxo de conversa ao n8n. O piloto começa com `wa.me`. A fase 2 requer ligar o adaptador à fila, receber e correlacionar `messages.update` e provar o envio com o número de teste autorizado por Thyago.
- Todos os pacotes de engenharia e produto do plano de auditoria (`COR-01` a `COR-07`, `UX-DECISIONS`, `UI-POLISH` e `AUD-FOLLOWUP`) e a higiene estrutural/arquitetural estão concluídos (`done`) na `main`.
- Por decisão de Thyago em 2026-11-07, os itens de infraestrutura externa e preparação de campo (`WA-PILOT` e `PILOT`) permanecem no **backlog** até a ativação no salão piloto. O `PILOT` não depende do `WA-PILOT`: pela [DEC-032](../adr/DEC-032-WhatsApp-via-Evolution-API.md) o piloto começa com `wa.me`. Seguem como dependências, entre outras, `LOAD-TEST` e o ambiente final.

- **Economia de contexto dos workers (Handoff #084, 2026-11-22):** histórico de passagens arquivado, boot limitado à última passagem e à tarefa pelo ID, esforço médio no backend nível 2, saída compacta de testes e política de paralelismo e slots alinhadas na fila e nas instruções.

- **Recuperação manual da gestora (`GESTORA-RECOVERY`, Handoff #085, 2026-11-22):** integrada à `main` em `a1bfff3` com aprovação de Thyago. O script simula ou redefine a senha, revoga sessões e invalida links anteriores à recuperação. Prova no PostgreSQL descartável do slot 1 e verificações pós-merge concluídas. Procedimento revisável na [CORE-01](../specs/mvp-v3/core/CORE-01-IDENTIDADE-E-PRONTIDAO.md#gestora-recovery--recuperação-manual-da-gestora).

## Ambiente e limites

Desenvolvimento `3000`/`PG 55434`; testes `3101`/`PG 55435`, PostgreSQL `160015` e `37` migrations alinhadas. Sem seed global/demo/remoto/mensagens reais. Recepção vê itens/preços/total/desconto/gorjeta para cobrar; gestão financeira somente gestora; profissional vê próprios ganhos ([Decisões](../specs/mvp-v3/DECISIONS.md)). WhatsApp pela Evolution API ([DEC-032](../adr/DEC-032-WhatsApp-via-Evolution-API.md); piloto começa com `wa.me`) e piloto continuam separados e pendentes na fila.
