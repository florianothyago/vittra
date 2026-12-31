---
title: Última passagem de bastão
updated: 2026-12-31
status: current
lifecycle: active
knowledge_kind: fact
project: Fechou
---

# Última passagem de bastão

> Passagens anteriores: [arquivo até #080](../archive/HANDOFF-ate-080.md).

## Handoff — Total na tela de marcar horário (2026-12-31)

- **Defeito:** o rodapé de `painel-marcar.tsx` multiplicava por 100 um preço que já chega em reais (`src/shared/db/client.ts` converte na leitura). Um serviço de R$ 100,00 aparecia como R$ 10.000,00. Só a exibição errava; o total não vai no pedido.
- **Correção:** o total soma serviço e adicionais em reais. O teste `painel-marcar.test.tsx` falhava antes da correção.
- **Armadilha:** o teste `envia batimento e interrompe consultas ao desconectar` (`src/app/api/eventos`) falha de vez em quando na suíte completa. Já ocorre na `main` `dfe72e2`: com a coleta de memória do Node forçada antes de `abort()`, falha sempre. Efeito em produção não apurado.
- **Não rodou:** integração PostgreSQL e E2E.

## Handoff — Fotos no disco da VPS (THY-71, 2026-12-22)

- [DEC-033](../adr/DEC-033-Fotos-no-Disco-da-VPS.md): `FECHOU_STORAGE_MODE=disco` guarda as fotos no volume `fotos`, compartilhado por `app` e `ops`. O Compose usa esse modo por padrão.
- Provado em ambiente descartável com as imagens `app`, `ops` e `migrate`: envio, limite de 3, leitura pública, remoção, recriação do app sem perda e expurgo após 30 dias.
- O staging tem `FECHOU_STORAGE_MODE=disabled` no Coolify e continua sem fotos até essa variável mudar para `disco`.
- **Next Action Prompt:** após a publicação, mudar a variável no staging, agendar `bun run scripts/expurgar-fotos-removidas.ts` no serviço `ops` e provar envio, backup e restauração com fotos.

## Handoff — Validação do PostHog no staging (2026-12-21)

- No Vittra de staging, o PostHog recebeu `user_logged_in` e `appointment_created`. A gravação da Agenda mostrou o texto do teste mascarado e o erro de navegador apareceu no painel.
- A rota temporária do [Preview #37](https://github.com/florianothyago/vittra/pull/37) respondeu HTTP 500. O [Error Tracking](https://us.posthog.com/project/762786/error-tracking) recebeu a exceção às 14h02min07s de Brasília com `lado=servidor`, `origem=error-mapper` e biblioteca `posthog-node`.
- Thyago confirmou que parou o preview. A configuração acordada para próximos testes mantém `VITTRA_QA_POSTHOG_SERVER_ERROR=0` no escopo de preview. A rota fica restrita à branch temporária.
- A rodada encerrou a validação de captura. Upload de source maps e criação automática de itens no Linear a partir do PostHog ficaram fora deste aceite. Novos testes entram conforme a necessidade.

## Handoff — VPS: acesso administrativo e ensaio do Compose (THY-67, 54, 55, 70, 2026-12-01)

- **THY-67:** painel do Coolify (`8000`), tempo real (`6001-6002`) e Traefik (`8080`) bloqueados na interface pública por regra `DOCKER-USER` (IPv4 e IPv6, comentário `fechou-thy67`), reaplicada pelo serviço `fechou-admin-lockdown.service`. Acesso só por túnel: `ssh -N -L 8000:localhost:8000 -L 6001:localhost:6001 -L 6002:localhost:6002 hostinger`.
- **Ensaio (`main` `8f0154c`):** projeto Compose descartável `fechou-ensaio` em `/data/fechou/ensaio`, fora do Traefik. Migração ok, sem portas publicadas, rede `database` interna, limites aplicados, `/api/health` 200 com `storage: disabled`. Os quatro pontos do `ops` rodaram; o expurgo sai com 1 (`configuration_missing`) enquanto as fotos estão desligadas.
- **BKP-A:** dump, cópia cifrada fora da VPS, restauração isolada com contagens iguais e override de rollback funcionaram. A compatibilidade de versão anterior só pode ser provada no primeiro release real.
- **Achado:** sem a chave do PostHog, a imagem `runtime` mantém 143 `.map` em `.next/server` (não públicos).
- **Next Action Prompt:** com Thyago logado no Coolify pelo túnel e o domínio de staging definido, substituir o recurso Dockerfile do ambiente `staging` por um recurso Docker Compose Raw (`compose.coolify.yaml`), cadastrar as tarefas do `ops` e conferir HTTPS/HSTS (THY-69, THY-53). O ensaio parado em `/data/fechou/ensaio` pode ser removido depois.

## Handoff — CI para PRs em rascunho (THY-10, 2026-12-01)

- **Mudança:** a checagem do plano segue ativa em rascunhos. A bateria completa roda quando uma PR com mudança de código é marcada como pronta e após alterações de código na `main`.
- **Operação:** manter as PRs de origem em rascunho até o merge do lote. Voltar ao rascunho cancela a bateria em andamento. O aceite operacional depende da revisão e do merge autorizados.

## Handoff — Acessibilidade do gráfico de faturamento (2026-12-01)

- **Defeito:** o `<svg role="img">` do `AreaTrajectoryChart` continha pontos focáveis; o axe reprovou como `nested-interactive` no `AUD-VISAO-GERAL`, na `main` `93841e8`.
- **Correção (branch `fix/grafico-nested-interactive`):** o SVG passa a `role="group"`, mantendo o nome acessível.
- **Evidência local:** teste novo visto falhando antes; arquitetura 21/21, interface 56/56, tipos, lint, Vitest 1244 (150 pulados), E2E 23/23.
- **Em aberto:** a falha apareceu em uma execução e não na anterior, com o mesmo código; não foi apurado por que o axe encontrou o gráfico do mês depois da troca para “Ano”.

## Handoff — CI das PRs de pré-staging (2026-12-01)

- **Causas, presentes na `main` `be74ac1`:** o E2E subia o servidor de produção sem as variáveis de fotos e `/api/health` respondia 503; o job de integração não instalava Bun (`spawn bun ENOENT`, seguido de `kill EPERM` ou desligamento do runner); o E2E do link da reserva buscava o dia por expressão que também casava 15 e 25.
- **Correção (branch `fix/ci-bun-e2e`):** Supabase fictício no servidor E2E, Bun 1.3.10 no job de integração e `\b` no seletor do dia.
- **Evidência local:** com as PRs #21 a #26 juntadas sobre esta correção: lint, tipos, arquitetura 21/21, interface 59/59, Vitest 1332 (154 pulados), integração PostgreSQL 152 (5 pulados), E2E 23/23 e build das imagens `migrate`, `ops` e `runtime`.
- **Next Action Prompt:** com o CI verde, Thyago autoriza o merge desta correção; atualizar #21 a #26 com a `main`, conferir o CI e mesclar mediante autorização. THY-67 não depende dessas PRs.

## Handoff — Eventos de produto do PostHog (THY-33)

O onboarding logado emite após salvar uma etapa pendente, inclusive quando outras etapas já estão concluídas. A integração PostgreSQL confirma um único evento na repetição da lista de espera. Login e cadastro emitem no servidor com o ID da conta. Reserva pública e lista de espera emitem no servidor após criação, sem perfil de pessoa, com ID descartável por evento e só o ID do salão. A branch da THY-33 parte da main com a THY-34 integrada. O painel e a conferência de produção ficam para suas próprias etapas.

## Handoff — Ajustes da revisão do PostHog (THY-34)

A captura de erros de API usa a sessão do próprio request. O servidor preserva os frames e omite os valores do erro. O navegador limpa as mensagens de exceção e carrega o módulo de captura global sob demanda, somente após iniciar a observabilidade no documento logado. A correção aguarda Revisor e Segurança.

## Handoff — Privacidade do PostHog (THY-5, 2026-11-28)

- **Implementado na PR #17.** O PostHog só inicia no documento logado, depois da validação de sessão pelo proxy. URLs têm tokens redigidos, cliques automáticos e logs do console ficam desligados, atributos do replay são mascarados e imagens são bloqueadas.
- **Erros do servidor.** A captura exige contexto de sessão do proxy. Os eventos levam nome seguro, código Prisma quando disponível e metadados estáticos. A mensagem e a pilha originais ficam fora.
- **Continuidade.** Revisor e Segurança revisam a correção. Teste no navegador e build Docker com source maps ficam na etapa da VPS. Os cinco eventos adicionais seguem em THY-33.

## Handoff #090 — pontas soltas do visual (feito em 2026-11-21/22, integrado em 2026-11-24)

- **Integração:** branch `claude/project-thread-c0nta7` juntada à `main` `8481a6d` na branch `claude/project-thread-qwsumk`. Um conflito em `IdentidadeUseCases.ts`: a `main` extraiu a checagem do convite para `verificarConviteAtivo` (revogação após recuperação da gestora, #085); ficou essa versão, que já carrega o texto novo do link quebrado. Seção antes numerada #082, duplicada com o Docker local; renumerada aqui.

- **`text-ink-3` passa AA (decisão de Thyago, 2026-11-21):** #8A8D96 → #6B6E78 (4,83:1 no fundo, 4,51:1 no tile-2); `muted-foreground` acompanha. Reabre a decisão de 30/10 só para o texto secundário; botões roxo/coral com texto branco seguem como no lab. Teste `tokens.test.ts` exige ≥ 4,5:1.
- **Seed demo:** desativa profissionais fora de Bruna/Camila/Dani (as "Bruna Convidada" vinham do `capture-gestora-desk`, não do seed). A régua "Padrão Salão 50%" era gravada como 50/50/50 sem passar pelo cliente do app, que guarda percentual em pontos-base: virava 0,5% e o fechamento dava R$ 0,90 ao salão. Agora 5000/0/5000.
- **`STATUS-TELAS.md` refeito:** 78 capturas novas e nota por comparação lado a lado (0: 8 · 1: 1 · 2: 6 · 3: 15 · 4: 38 · 5: 29). Piores fora Mensagens: janela de mensagem da ficha (só abre o WhatsApp vazio), Configurações › Dinheiro (sem meta, por isso a Visão geral nunca mostra meta), "O que falta" que não detecta pendências, Visão geral › Clientes, passo 4 do onboarding com checkboxes nativos, convite expirado com "Token invalido".
- **Cores de estado como texto passam AA:** novos `--green-ink` #287A56, `--amber-ink` #93631D, `--red-ink` #BF4041, `--coral-ink` #AE4E4E (mistura com `--ink`, ≥ 4,6:1 no fundo, card, tile-2 e no próprio -50). `text-green/amber/red/coral(-d)/purple(-d)` viraram `text-*-ink` em 73 arquivos (234 trocas); fundos, bordas e pílulas sólidas não mudaram. Antes: verde 3,07, âmbar 2,9, vermelho 3,89, roxo 3,36. Teste em `tokens.test.ts` cobre cada `*-ink`. Baseline darwin do `test:visual` (`/dev/kit`) provavelmente precisa ser regravada no Mac.
- **Telas nota 2 do onboarding:** passo 4 (Equipe) troca os checkboxes nativos por pílulas marcáveis "Faz quais serviços" (`features/onboarding/components/servicos-da-profissional.tsx`), nota 2 → 4. O convite expirado de verdade já batia com o lab; a captura usava token inventado. `capture-gestora-desk` agora assina um convite vencido (precisa do `JWT_SECRET` do dev no ambiente) e o link quebrado diz "Este link de convite está incompleto ou não vale mais." em vez de "Token invalido ou expirado", nota 2 → 5.
- **Achados abertos:** agenda mostra só o primeiro nome (duas Brunas ficam iguais); inativas no topo de Cadastros › Equipe; código curto da reserva com 24 caracteres; `/profissional/historico` dá 404 (página real é `/profissional/agendamentos`).
- **Gates:** `test:arch` 21, `tsc`, `test:ui` 55, vitest 1166.
- **Correções na integração (2026-11-24):** pílulas do onboarding com o checkbox cobrindo a pílula (o `sr-only` travava AUD-NOVO-SALAO e COR-01 PR-05); botão do login em `bg-action-h` (4,77:1 com branco, o `bg-action` dava 3,53:1 e reprovava o axe) e busca de Clientes no celular com `min-w-0` (o input estourava a largura em 390 e 320 px). Essas duas falhas vinham da `main` depois do L1. E2E 23/23 com PostgreSQL 16 local e Supabase fictício.
- **Next Action Prompt:** as telas nota 1 e 2 que sobraram são funcionalidade, não acabamento: janela de mensagem com modelos, meta do mês em Configurações › Dinheiro (precisa de campo novo no banco), pendências recomendadas em "O que falta" e cartões de Clientes na Visão geral. Thyago escolhe a ordem.

## Handoff #091 — PostHog: erros, replay mascarado e source maps (2026-11-23)

- **Origem:** PR #17 aberta pelo agente do PostHog (`posthog/wizard-01a20a44ece1`), revisada e corrigida por Claude a pedido de Thyago. Aguarda merge de Thyago.
- **Entregue:** erros do navegador (`capture_exceptions`, `global-error.tsx`) e do servidor (`errorToHttpResponse` captura só o que vira 500; `onRequestError` em `src/instrumentation.ts` pega o resto, sem query string). Replay com `maskAllInputs` e `maskTextSelector: '*'` (agenda e reserva mostram nome e telefone). `identify` só com id, `salon_id` e papel. Telas usam `src/features/shared/analytics/posthog.ts`; servidor usa `src/shared/observability/posthog-server.ts`. Tudo é no-op sem `NEXT_PUBLIC_POSTHOG_*`.
- **Removido da PR original:** logs OpenTelemetry no `/api/health` (logava todo sucesso), `email` obrigatório em `/api/auth/me` e no login, eventos em `onboarding-gestora` e `reserva-publica` (quebravam a catraca UI-004), `throw` em desenvolvimento sem `.env`.
- **Build:** `NEXT_PUBLIC_POSTHOG_*` e `POSTHOG_PROJECT_ID` como `--build-arg`; `POSTHOG_API_KEY` como `--secret id=posthog_api_key`. `@posthog/nextjs-config` fica fora do `package.json` porque o postinstall baixa um binário e quebra `npm ci` sem internet aberta; o Dockerfile instala só quando o segredo existe.
- **Evidências:** arquitetura 21/21, interface 55/55, 5 testes novos em `src/shared/__tests__/posthog-server.test.ts`, 468 testes de `src/features`, `src/shared` e `src/__tests__` aprovados, ESLint limpo nos arquivos tocados. Neste ambiente o motor do Prisma não baixou: as 2 suítes que importam `@prisma/client` e o `tsc` completo ficaram sem prova; nenhum erro de tipo nos arquivos tocados. **Rodar `npx tsc --noEmit` e Vitest completo antes do merge.**
- **Pendente:** testar o build Docker com segredo e conferir symbol sets no PostHog; integração Error tracking → Linear (alerta para o time Fechou, estado Triage).

## Handoff #089 — L1 pré-VPS, correções rápidas de tela (2026-11-23)

- **Integração:** merge `beb67bd` da branch `florianothyago/l1-correcoes-rapidas` (commit `c0a0323`), aprovado por Thyago. D-01 (tela): agenda não chama `/api/agenda-grid` sem dia; D-05: Clientes da recepção não pede origens nem reativação; D-09: login no kit v3, "Gestão" acentuado, sem rodapé "v1.0 MVP"; D-10: escala com 7 dias em 1280 px (painel lateral só em 2xl); L-01: percentual da régua com vírgula; L-02: nome do cliente em até 2 linhas em 390 px.
- **Evidências:** arquitetura 21/21, interface 55/55 (baseline UI-002 do login 4→0), tipos limpos; Vitest na `main` `26bbc33` 1216 aprovados e 149 ignorados (`--testTimeout=60000 --maxWorkers=3`, por carga das worktrees paralelas). Capturas antes/depois em `docs/quality/l1-telas/`.
- **Calibração:** nível 2, Claude sonnet medium; sem paradas; timeouts do Vitest na rodada padrão por carga, não por erro.
- **Pendente:** subtítulo "Última visita…" ainda trunca na lista de Clientes; D-10 só aparece com o salão aberto no domingo.

## Handoff #088 — L3 pré-VPS, importação de cadastro B-01 (2026-11-23)

- **Integração.** Thyago aprovou a entrada da branch `florianothyago/importacao-cadastro-salao` na `main` pelo merge `6522f59`. A implementação `4b3b0f7` confere as três planilhas e aplica o lote em uma transação. A correção `03f1313` bloqueia réguas legadas sem salão ou exclusivas de outro serviço e inclui o esquema na confirmação do destino.
- **Evidência.** Antes do merge, 151 testes passaram no PostgreSQL descartável do slot 6, cobrindo conferência com erros, aplicação, reaplicação sem duplicar e reversão integral após falha. A [OPS-03](../specs/mvp-v3/operations/OPS-03-IMPLANTACAO-NO-SALAO.md#db-a--importação-do-cadastro-com-conferência) descreve o procedimento e liga o [relatório de exemplo](../quality/IMPORTACAO-CADASTRO-DRY-RUN.md).
- **Verificações pós-merge na main.** Com L1 e L2 integrados, arquitetura 21/21, interface 55/55, Vitest com 1.216 aprovados e 149 pulados, e TypeScript aprovado.
- **Calibração.** Nível 3, Codex `gpt-6.2-sol` high, 1 achado Opus corrigido e verificado por regressão.
- **Continuidade.** A importação de dados reais depende do destino autorizado e da conferência da gestora. O aceite do salão piloto segue em `PILOT`.

## Handoff #087 — L2 pré-VPS (2026-11-23)

- **Integração:** merge `77990b5` da branch `florianothyago/backend-pequeno-pre`, aprovado por Thyago. D-01 valida data da agenda; D-03 elimina cache da vitrine e comprova recusa de reserva de serviço inativo; B-02 faz o health retornar 503 em produção sem as variáveis de fotos e registra quais faltam.
- **Evidências na branch:** arquitetura 21/21, Vitest 1216 aprovados e 144 ignorados, tipos, interface 55/55, integração PostgreSQL 147/147 e E2E 23/23. Os testes E2E usaram credenciais fictícias e armazenamento em memória.
- **Calibração:** nível 2, Codex `gpt-6.1-terra` medium; uma parada correta por alteração no contrato de `/api/health`, aprovada por Thyago; houve corrida de `npm ci` no setup.
- **Pendente:** verificar configuração, acesso e buckets reais do Supabase na VPS; o health verifica apenas presença das variáveis.

## Handoff #086 — WA-PILOT fase 1 na `main` (2026-11-23)

- **Integração.** Thyago aprovou o merge da branch `florianothyago/wa-pilot-fase-1`. Entrou em `c2e7cd1`, com implementação `a05c29c`, correções `87671f2` e fechamento de M1 em `4e5805f`. A [DEC-032](../adr/DEC-032-WhatsApp-via-Evolution-API.md) define envio direto Fechou → Evolution e n8n restrito às conversas do chatbot.
- **Evidência.** O adaptador devolve o ID do recibo `key.id` e a finalização do envio grava na coluna existente. Os testes usaram transporte e Prisma simulados. A prova anterior com Evolution 2.3.7 local confirmou autenticação e rejeição de instância ausente, sem pareamento nem envio real. Veja a [INT-01](../specs/mvp-v3/integration/INT-01-N8N-WHATSAPP-E-CHATBOT.md).
- **Verificações pós-merge com o slot 2.** TypeScript, arquitetura 21/21, interface 55/55, Vitest com 1.205 aprovados e 143 pulados, e `check:plan`.
- **Calibração.** Previsto pelo padrão do time para integração externa, nível 3, Codex GPT-6.2 Sol com esforço alto e revisão independente de outro fornecedor. Realizado, uma rodada de implementação, uma de revisão e duas de correção, a última após a decisão de Thyago sobre M1. As duas correções foram verificadas por testes, sem nova rodada de revisão independente.
- **Continuidade.** `WA-PILOT` segue bloqueada na fase 2. Ligar o adaptador à fila, receber e correlacionar `messages.update` no Fechou e provar o envio com o número de teste autorizado por Thyago. O n8n cuida apenas do chatbot e o piloto começa com `wa.me`.

## Handoff #085 — recuperação manual da gestora na `main` (2026-11-22)

- **Feito:** Thyago aprovou a integração da opção 4a. A branch `florianothyago/gestora-recovery-identidade` entrou no merge `a1bfff3`, com implementação `bd7a2df` e correções `492e48f`. O [procedimento na CORE-01](../specs/mvp-v3/core/CORE-01-IDENTIDADE-E-PRONTIDAO.md#gestora-recovery--recuperação-manual-da-gestora) é o padrão revisável da D-03.
- **Provas na branch:** PostgreSQL descartável do slot 1 (146 testes) confirmou simulação sem escrita, ausência de senha na saída, sessão antiga com HTTP 401, novo login e isolamento por conta e salão. Prévia e aceite recusaram convites e links de redefinição anteriores à recuperação. Links novos e os identificados de outras gestoras permaneceram válidos.
- **Verificações pós-merge:** `npm run test:arch` (21), `npx tsc --noEmit`, `FECHOU_TEST_SLOT=1 npx vitest run --reporter=dot` (1165 aprovados e 143 ignorados) e `npm run test:ui` (55).
- **Calibração:** nível 3, Codex `gpt-6.2-sol` high. Revisão Opus encontrou 1 achado importante, sobre convites e links de redefinição emitidos antes da troca. Uma rodada de correção validada pelos testes, sem segunda revisão.
- **Next Action Prompt:** seguir a fila vigente. A D-03 registra para revisão futura requisições que já estavam em andamento e auditoria persistida.

## Handoff #084 — economia de contexto dos workers (2026-11-22)

- **Feito:** passagens até #080 arquivadas sem alterar conteúdo; boot consulta só a última passagem e a tarefa pelo ID; backend nível 2 usa esforço médio; Vitest e Playwright usam saídas compactas; regras de paralelismo, slots e criação de bots alinhadas em AGENTS, TIME-DE-AGENTES e fila.
- **Provas na branch:** check:plan, test:arch (21), tsc, lint, test:ui (55), Vitest (1165 aprovados, 142 ignorados). Sem integração ou E2E nesta tarefa.
- **Calibração:** nível 1, Codex `gpt-6.1-terra` low, 2 rodadas; HANDOFF de 30 KB para 5 KB.
- **Next Action Prompt:** consultar a fila pelo ID e respeitar bloqueios e regras de paralelismo vigentes.

## Handoff #083 — banco de teste por worker na `main` (2026-11-22)

- **Branch:** `florianothyago/test-slots`, coordenada pelo bot CTO no Orca. Fora da fila (infra de teste).
- **Feito:** `FECHOU_TEST_SLOT` (0 a 9) em `scripts/e2e-slot.mjs`, usado por `scripts/e2e-postgres.mjs`, `compose.e2e.yaml` e `playwright.config.ts`. Slot 0 (padrão) igual a antes: PG 55435, app 3101, projeto `fechou-e2e-20261020`. Slots 1–9: PG 55441–55449, app 3111–3119, projeto `fechou-e2e-slot-N`, volume `fechou_e2e_slot_N_data` descartável. `npm run db:e2e:down` só aceita slot ≥ 1 e confere rótulos do volume e do container antes de apagar (`a99b46b9`). Guia em `docs/reference/DOCKER-LOCAL.md`.
- **Correção à parte:** `AUD-NOVO-SALAO` quebrava depois das 21h (data calculada em UTC, agenda no dia de São Paulo); agora usa meio-dia do dia civil do salão (`62d34784`).
- **Provas:** integração slots 1 e 2 simultâneos 145/145 cada (35,7 s); `test:e2e` slot 0 23/23; `test:e2e` slot 1 23/23 em paralelo com integração slot 0 145/145; `db:e2e:down` slots 1 e 2 sem tocar slot 0 nem o banco de dev.
- **Gates:** `check:plan`, `test:arch` 21, `tsc`, `lint`, `test:ui` 55, `vitest` 1165 PASS / 142 SKIP.
- **Calibração (TIME-DE-AGENTES):** nível 2, Codex `gpt-6.1-terra` high; 3 rodadas (parou certo após 2 falhas do mesmo teste; diagnóstico mostrou defeito antigo de fuso; correção nível 1 aprovada por Thyago). Sem revisão separada.
- **Next Action Prompt:** regras de paralelo e corte de custo (HANDOFF enxuto, leitura só da tarefa, esforço médio no nível 2, saída de teste curta); `WA-PILOT` com Evolution API; `GESTORA-RECOVERY`.

## Handoff #082 — Docker local na `main` (2026-11-22)

- **Branch:** `florianothyago/docker-local`, coordenada pelo bot CTO no Orca. Fora da fila (preparação local liberada pelo OPS-03 ENV-A).
- **Feito:** `Dockerfile` multi-stage (Node 22.16, Prisma gerado no build, etapa `migrate` separada, usuário `node`), `.dockerignore`, `compose.local.yaml` (projeto `fechou-local`: `postgres` 55436, `migrate`, `app` 3200, `evolution` v2.3.7 8085 com `evolution-db` próprio, `n8n` 5679, tudo em `127.0.0.1`), `.env.docker.example` (valores fictícios; `.env.docker` ignorado), scripts `docker:up|down|logs`, guia `docs/reference/DOCKER-LOCAL.md` (`4fb152c`). Sem WhatsApp conectado, sem Supabase real.
- **Provas:** sobe do zero, `migrate` sai 0, 37 migrations persistem após `down`/`up`; `/login`, Evolution e n8n HTTP 200; CSS e `public` servidos pelo container; login responde 401 consultando o banco. Imagem do app ~558 MB.
- **Gates:** `check:plan`, `test:arch` 21, `tsc`, `lint`, `test:ui` 55, `vitest` 1165 PASS / 142 SKIP, `build`.
- **Aberto:** `npm ci` aponta 17 vulnerabilidades (10 moderadas, 7 altas), preexistentes; persistência de dados do n8n e da Evolution não provada (sem dados).
- **Calibração (TIME-DE-AGENTES):** nível 2, Codex `gpt-6.1-terra` high, passou de primeira (1 correção interna de `DIRECT_URL`), sem revisão separada.
- **Next Action Prompt:** banco de teste por worker (paralelismo); `WA-PILOT` com Evolution API; `GESTORA-RECOVERY`.

## Handoff #081 — fotos no Supabase Storage na `main` (2026-11-22)

- **Branch:** `florianothyago/storage-fotos` (sobre a branch wip `STORAGE`), coordenada pelo bot CTO no Orca.
- **Feito:** adaptador `SupabaseStorageFotos` no catálogo (`49e1f9c`): bucket público `servicos`; foto removida vai para o bucket privado `servicos-lixeira` no mesmo caminho e o desfazer em até 30 dias a traz de volta; checagem de gestora, serviço do salão e limite de 3 fotos antes de gravar; `Cache-Control: no-store` no envio (link público para em até 60 s); marcador intermediário com `ordem` negativa nas removidas (sem migration); expurgo por `scripts/expurgar-fotos-removidas.ts`; fallback em memória sem config. DEC-029, `docs/modules/catalogo.md` e OPS-03 atualizados (`af4193c`). Revisão pediu reconciliar movimentações interrompidas (`7c1761e`). Prova real no projeto Supabase de teste aprovada por Thyago.
- **Gates:** `check:plan`, `test:arch` 21, `tsc`, `lint`, `test:ui` 55, `vitest` 1165 PASS, `test:integration:e2e` 145 (PG 55435), `build`, `test:e2e` 23/23.
- **Implantação (OPS-03):** criar `servicos` (público) e `servicos-lixeira` (privado) no ambiente final; agendar o expurgo na VPS.
- **Calibração (TIME-DE-AGENTES):** nível 3 (integração externa), Codex `gpt-6.2-sol` high, várias rodadas (paradas de escopo e reinícios de Docker/Orca); revisão Claude `opus` alto, 2 ajustes; correção passou de primeira, sem segunda revisão.
- **Next Action Prompt:** `WA-PILOT` com Evolution API (reescrever INT-01 e o comentário em `src/modules/comunicacao/index.ts:52`); `GESTORA-RECOVERY`; refatorações adiadas de Início/Agenda; `LOAD-TEST` depois da VPS.
