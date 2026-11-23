---
title: Mapa pré-VPS — bugs, lapidação, animações, fotos e cadastro do salão
updated: 2026-11-23
status: current
lifecycle: active
knowledge_kind: fact
project: Fechou
---

# Mapa pré-VPS (2026-11-23)

> **Objetivo:** dizer o que falta, o que está quebrado e o que pode esperar antes de subir o Fechou na VPS para o salão piloto. É uma auditoria só de leitura (nível 1): nenhum código de produto, schema, contrato ou item da fila foi alterado.

- **Base:** branch `florianothyago/mapa-pre-vps` sobre `main` `8662df1`.
- **Ambiente:** `FECHOU_TEST_SLOT=3` (PostgreSQL 55443, app 3113), banco descartável já removido com `npm run db:e2e:down`. Sem mensagens reais, sem Supabase real, sem produção.
- **Dados de navegação:** cópia do `scripts/seed-demo.cjs` (salão fictício "Studio Exemplo") rodada fora do repositório contra o slot 3, porque o seed só aceita a porta 55434 (ver achado L-12).
- **Capturas:** `docs/quality/mapa-pre-vps/` com o padrão `<papel>-<rota>-<largura>.png` (`m390` = celular 390 px, `d1280` = computador 1280 px) e `fluxo-*.png` para as interações.

## Resumo

| Prioridade | Quantidade |
| --- | --- |
| **Bloqueia piloto** | 3 |
| **Deveria ter** | 13 |
| **Depois** | 10 |

**Os 5 mais graves:**

1. **B-01**: não existe importação em lote com dry-run (OPS-03 DB-A). Hoje cada serviço e cada profissional é cadastrado à mão, um por um.
2. **B-02**: as fotos dependem de configuração que ainda não existe na VPS (Supabase, os dois buckets e o expurgo agendado). Sem ela, o sistema guarda as fotos na memória, sem erro visível, e elas somem quando o servidor reinicia.
3. **B-03**: o login tem a aba "Criar Conta" aberta. Na VPS, qualquer pessoa na internet pode criar um salão.
4. **D-01**: a agenda no celular (gestora e recepção) gera um erro 500 a cada abertura (`/api/agenda-grid?data=`).
5. **D-02**: dois números diferentes aparecem como "Recebido hoje": R$ 295 no Início e R$ 1.495 no Financeiro › Dia. O Financeiro soma o aluguel da sublocada sem mostrar a linha correspondente e chama o total de "3 comandas".

## 1. Resultado dos gates e testes

| Verificação | Resultado |
| --- | --- |
| `npm run test:arch` | 21 PASS |
| `npx tsc --noEmit` | PASS |
| `npm run test:ui` | 55 PASS (totais da catraca: UI-001 87, UI-002 102, UI-003 98, UI-004 15, UI-006 0, UI-008 0) |
| `npx vitest run` | 1205 PASS / 143 SKIP / 0 FAIL (191 arquivos) |
| `npm run lint` | PASS |
| `npm run test:integration:e2e` (slot 3) | 146 PASS / 0 FAIL (21 arquivos) |
| `npm run test:e2e` (slot 3) | 23/23 PASS (1,1 min) |

Observação de processo: a worktree veio com `node_modules` incompleto, sem a pasta `.bin`, e os gates falharam com `vitest: command not found`. Foi preciso rodar `npm ci` e `npx prisma generate` antes (ver L-10).

## 2. Achados

Legenda: **Nível** pela tabela de [TIME-DE-AGENTES](../reference/TIME-DE-AGENTES.md) (1 apresentação, 2 comportamento num módulo, 3 dinheiro/agenda concorrente/sessão/permissão/integração externa/schema/contrato). **Quem**: UI = Claude, backend = Codex.

### Bloqueia piloto

| ID | O que é | Onde | Nível · Quem |
| --- | --- | --- | --- |
| **B-01** | **Falta cadastro em lote com conferência.** Não existe script nem tela de importação (nenhum `importar`/CSV em `src/` ou `scripts/`). O OPS-03 DB-A pede importação com dry-run, relatório de duplicidades e erros, e reconciliação assinada pela gestora. Hoje, para 20–40 serviços e 5–10 profissionais, o caminho é cadastrar um por um em Cadastros, e só no computador (no celular a tela mostra "Cadastros completos no computador"). Cada serviço exige salvar antes de subir fotos, escolher régua e marcar quem faz. Cada profissional exige nome, vínculo, regra de repasse, serviços e, à parte, a escala em Configurações. O onboarding cobre só a lista pronta de modelos por área (preço editável, duração fixa do modelo) e a equipe básica. Ver seção 5. | `docs/specs/mvp-v3/operations/OPS-03-IMPLANTACAO-NO-SALAO.md` (DB-A); capturas `gestora-cadastros-m390.png`, `fluxo-servico-painel-d1280.png`, `fluxo-profissional-painel-d1280.png` | 3 · backend (escreve catálogo, identidade, régua de comissão e escala, ou seja, mais de um módulo). **Alternativa (decisão do Thyago):** cadastro manual assistido usando a planilha como roteiro, sem script. |
| **B-02** | **Fotos sem configuração real na VPS.** Sem `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, o sistema usa o armazenamento em memória. Em produção isso gera só um `console.warn` e as fotos somem quando o servidor reinicia. A vitrine passa a servir `data:image/webp;base64` dentro do JSON. Faltam também os buckets `servicos` (público) e `servicos-lixeira` (privado) e o agendamento diário de `scripts/expurgar-fotos-removidas.ts`. | `src/modules/catalogo/infrastructure/obterArmazenamentoDeFotos.ts:14-18`; E2E imprimiu "Storage de fotos sem SUPABASE_URL…" | Ops (Thyago/CTO) + 2 · backend: falhar o readiness em produção quando faltar a config, em vez de cair para memória sem aviso. |
| **B-03** | **Cadastro público de salão aberto.** `/login` tem a aba "Criar Conta" e `POST /api/auth/register` é público. A trava de abuso fica em memória e conta por e-mail, então trocar o e-mail contorna o limite. Na VPS do piloto, qualquer pessoa cria um salão (tenant). | `src/lib/authz.ts:63`; `src/app/login/page.tsx`; `src/modules/identidade/application/use-cases/IdentidadeUseCases.ts:32-46`; captura `publico-login-m390.png` | 3 · backend (identidade). **Decisão do Thyago:** fechar o cadastro no piloto (variável de ambiente) ou manter. |

### Deveria ter

| ID | O que é | Onde | Nível · Quem |
| --- | --- | --- | --- |
| **D-01** | **Erro 500 a cada abertura da Agenda no celular.** O `GestoraAgenda` passa `dia ?? ''` para `useGrade`. Como `'' !== null`, a consulta dispara antes de saber o dia e chama `/api/agenda-grid?data=`. O servidor não valida a data: `data=` e `data=abc` dão 500, e `data=2026-13-45` dá 200 com o dia "rolado" sem aviso. A tela se recupera em seguida, mas o log da VPS terá um 500 por abertura. | `src/features/agenda/screens/agenda-celular.tsx:507`; `src/modules/agenda/application/queries/grid.ts:13-19`; `src/shared/civil-time/agenda-time.ts:31`; captura `gestora-agenda-m390.png` | UI 1 · Claude (passar `null`); backend 2 · Codex (validar `YYYY-MM-DD` e devolver 400) |
| **D-02** | **"Recebido hoje" diferente entre telas.** O Início mostra R$ 295 (de R$ 660 previstos). O Financeiro › Dia mostra "Recebido hoje · 3 comandas R$ 1.495", com Pix de R$ 1.300 no resumo por forma. A tabela só tem R$ 295. A diferença é o aluguel da sublocada (R$ 1.200 em Pix), que o caixa soma de propósito (`tipo: 'aluguel'`) mas não mostra como linha, e o rótulo fala em "comandas". O cálculo do caixa parece certo; o problema é a apresentação e a coerência entre telas. Além disso, o rodapé do cartão corta o texto ("Previsto do dia: R$ 1…"). | `src/modules/financeiro/infrastructure/PrismaCaixaV3.ts:41`; `src/features/financeiro/dia/screens/financeiro-dia.tsx:252,260`; capturas `gestora-financeiro-d1280.png`, `gestora-raiz-d1280.png` | 2 · Claude (rótulo e linha do aluguel na tabela). Parada: se precisar mudar a consulta, sobe para 3 com Codex. **Decisão do Thyago:** o Início deve contar o aluguel? |
| **D-03** | **Vitrine demora até 60 s para refletir mudanças.** `unstable_cache(..., {revalidate: 60})` sem `revalidateTag` nas escritas do catálogo. Na prova, a foto enviada apareceu no painel, mas a folha pública logo em seguida ainda mostrava o gradiente; a API só trouxe a foto depois. O mesmo vale para preço, nome e serviço inativado (não verifiquei se a reserva de um serviço recém-inativado é recusada no servidor: conferir). | `src/app/api/vitrine/[slug]/route.ts:5`; capturas `fluxo-servico-foto-enviada-d1280.png` e `fluxo-publico-folha-servico-m390.png` | 2 · Codex |
| **D-04** | **Recepção cai numa página crua "Acesso negado".** Ao abrir `/financeiro`, `/cadastros` ou `/configuracoes` (por link, favorito ou digitando), a recepção recebe texto puro sem layout, com status 403. A gestora e a profissional são redirecionadas para a tela inicial. | `src/proxy.ts:63`; captura `recepcao-financeiro-d1280.png` | 2 · Codex (permissão; só mudar a resposta para redirect, sem mexer na regra) |
| **D-05** | **Clientes da recepção chama APIs só da gestora.** Cada abertura gera dois erros 403 no console: `/api/clientes/origens` e `/api/clientes/reativacao`. | `src/features/clientes/api/clientes-client.ts:218,232`; captura `recepcao-clientes-m390.png` | 2 · Claude (não pedir quando `papel === 'recepcionista'`) |
| **D-06** | **Sem campo de descrição do serviço.** `descricaoVitrine` existe no banco, é aceita pela API e aparece na folha pública, mas o painel de serviço não tem campo para editar. Só o seed preenche. | `src/features/cadastros/screens/painel-servico.tsx` (campos nas linhas 278-299); captura `fluxo-publico-folha-servico-m390.png` | 2 · Claude |
| **D-07** | **Sem página de erro, 404 e carregamento.** Não há `error.tsx`, `not-found.tsx` nem `loading.tsx` em `src/app`. Erros e páginas inexistentes usam o padrão do Next, em inglês. Um slug inexistente (`/nao-existe-salao`) manda para o login. | `src/app/`; captura `publico-nao-existe-salao-m390.png` | 2 · Claude |
| **D-08** | **Link curto do salão leva ao login.** `/studio-exemplo` (o que a cliente digita de cabeça) vai para `/login?redirect=…`. Só `/studio-exemplo/agendar` e `/studio-exemplo/<apelido>` são públicos. | `src/lib/authz.ts` (rotas públicas); captura `publico-studio-exemplo-m390.png` | 2 · Codex (rota pública nova = contrato de acesso) |
| **D-09** | **Tela de login fora do kit v3 e com texto errado.** "Gestao de salao de beleza" está sem acento e "Fechou v1.0 MVP" aparece no rodapé. O visual (gradiente rosa, `text-gray-600`) é o antigo. É a primeira tela que a equipe do salão vê. | `src/app/login/page.tsx:105,285`; captura `publico-login-m390.png` | 1 · Claude |
| **D-10** | **Grade da escala cortada no computador.** Em 1280 px a coluna "Dom" some e "Sáb" fica cortada dentro do cartão; não há indicação de rolagem. | `src/features/configuracoes/screens/secao-escala.tsx`; captura `fluxo-config-escala-d1280.png` | 1 · Claude |
| **D-11** | **Início se contradiz quando há atendimento fora da escala.** "Equipe hoje" mostra todas de folga e "Equipe agora: 0 atendendo", enquanto a Bruna está "em atendimento" e com cliente na espera. "Agenda ocupada 0%" aparece junto de "cheia daqui pra frente". O gatilho no teste foi o seed (segunda-feira sem escala), mas o caso real acontece com um encaixe num dia de folga. | `src/features/inicio/` (tela adiada); capturas `gestora-raiz-d1280.png`, `gestora-raiz-m390.png` | 2 · Claude (junto da refatoração do Início) |
| **D-12** | **Sem reordenar fotos nem escolher a capa.** A API `PUT /api/servicos/[id]/fotos` (ordem) existe, mas a tela só adiciona e remove. A capa é sempre a primeira enviada. | `src/app/api/servicos/[id]/fotos/route.ts`; `painel-servico.tsx` | 2 · Claude |
| **D-13** | **Dependências com vulnerabilidades conhecidas.** O Handoff #082 registrou 17 (7 altas) no `npm ci`. Revisar antes de expor na internet. | `package.json` | 2 · Codex |

### Depois

| ID | O que é | Onde | Nível · Quem |
| --- | --- | --- | --- |
| L-01 | Percentual da régua com ponto ("0.5%"), não vírgula. | `src/features/cadastros/screens/aba-reguas.tsx:60`; `fluxo-cadastros-reguas-d1280.png` | 1 · Claude |
| L-02 | Nomes truncados demais na lista de Clientes em 390 px ("Fernanda Li…"). | `recepcao-clientes-m390.png` | 1 · Claude |
| L-03 | `<style>` inline para esconder a barra do topo na agenda do celular (gambiarra; melhor uma prop do shell). | `src/features/agenda/screens/agenda-celular.tsx:512` | 1 · Claude |
| L-04 | Duas bibliotecas de animação CSS: `tw-animate-css` (importada em `globals.css:2`) e `tailwindcss-animate` em `tailwind.config.ts`. Com Tailwind v4 sem `@config`, o arquivo de config provavelmente nem é lido: conferir e remover a sobra. | `src/app/globals.css:2`; `tailwind.config.ts:2,62` | 1 · Claude |
| L-05 | Arquivos de tela grandes (UI-004): onboarding 986 linhas, reserva pública 955, clientes celular 866, agenda celular 568. Dificultam a lapidação. | `src/__tests__/ui/design-system-baseline.json` | 2 · Claude |
| L-06 | `NextClientCard` do kit só é usado no `/dev/kit`; o início da profissional ainda tem cartão próprio (já sabido, adiado). | `src/components/v3/next-client-card.tsx` | 2 · Claude |
| L-07 | Trava de tentativas de login e cadastro em memória (`InMemoryIdentityAbuseControl`, sal padrão `fechou-rate-limit-default-salt`). Serve para uma instância só; zera a cada reinício. | `src/modules/identidade/infrastructure/InMemoryIdentityAbuseControl.ts:29-34` | 3 · Codex |
| L-08 | O banco não garante que A+B+C da régua somem 100%: só a tela e a API conferem. O CHECK aceita 0–10000 em cada parte. Qualquer importação precisa validar a soma. | `prisma/migrations/20260804224000_financial_integrity_constraints/migration.sql:17,21` | 3 · Codex (schema) |
| L-09 | A régua é gravada em centésimos de ponto (50% = `5000`). O seed grava `50`, que vira 0,5%, e por isso a estimativa da profissional ("Até o fim do dia ≈ R$ 111,60") fica errada nos dados de demonstração. A importação precisa converter. | `scripts/seed-demo.cjs:250-251`; `fluxo-cadastros-reguas-d1280.png`; `profissional-profissional-m390.png` | 1 · Codex (seed) |
| L-10 | Processo: worktree do Orca nasce sem `node_modules/.bin`, e o seed só aceita 55434 (não roda nos slots). O seed também não cria escala de segunda e domingo, mas cria agendamentos "hoje". | `scripts/seed-demo.cjs:10,163-177` | 1 · Codex |

## 3. Leitura rápida dos pontos de risco

- **Dinheiro:** a integração (146) e o E2E (`closing-recovery`: reconciliação 230/60/40/115/15 em centavos, retomada com mesma chave) passam. A única incoerência vista é de apresentação (D-02). Nenhum UPDATE de ledger apareceu na leitura.
- **Agenda concorrente:** escrita pelo `PrismaOperationRunner` com transação serializable e retentativa (`src/shared/serializable-retry/with-serializable-tx.ts:69`). Sem achado novo. A disponibilidade respeita a escala; **escala vazia usa o horário do salão**, e escala parcial trata os dias sem linha como folga (`src/modules/agenda/application/queries/balcao.ts:29-31`). Isso importa no cadastro: preencher os 7 dias de cada profissional.
- **Sessão:** cookie `httpOnly`, `secure` em produção, `sameSite=lax`, 7 dias (`src/shared/http/session-response.ts:4`). Revogação checada no proxy em toda requisição. **Na VPS, o HTTPS é obrigatório**, senão o cookie `secure` não é gravado. As travas de tentativas ficam em memória (L-07).
- **Fotos:** o envio confere a gestora, o serviço do salão, o limite de 3 e a declaração de autorização antes de gravar. O arquivo é limitado a 10 MB no cliente e no servidor e convertido para WebP 1280×1600 (`PrismaFotosV3.ts:28-29`). A gravação no armazenamento acontece dentro da transação, protegida contra repetição.

## 4. Animações

### O que existe hoje

- **Bibliotecas:** `framer-motion` 12 (usado em `segmented.tsx` e `undo-toast.tsx`, com `MotionConfig reducedMotion="user"` também no `app-providers.tsx`), `tw-animate-css` (entrada e saída de diálogo, popover, sheet e drawer do Radix), `vaul` (gaveta) e `sonner` (toasts).
- **CSS próprio** (`src/app/globals.css`): `drift` no fundo vivo, `breathe`, `sdot-pulse` no ponto de sincronização, `confetti` na reserva pública concluída e transições de pressão em `.tile` e `.nav`.
- **Movimento reduzido:** regra global em `globals.css:241-249` (zera durações) mais exceções explícitas para `drift` e `confetti`. Já está bem coberto.
- **O que não existe:** transição entre telas (sem `template.tsx`, sem View Transitions), entrada ao abrir o sistema, esqueleto de carregamento padronizado e retorno visual de "salvo" além do toast.

### Plano curto (não implementado)

| Parte | O que fazer | Onde encaixar | Custo |
| --- | --- | --- | --- |
| 1. Entrada ao abrir | Logo e cartões do Início entram em cascata curta (opacidade + 8 px, 40 ms entre itens, total ≤ 400 ms), uma vez por sessão. | `src/features/inicio/screens/*` e `src/features/profissional/screens/inicio-profissional.tsx` com `motion` + `staggerChildren`; guardar "já animou" em `sessionStorage` | Baixo (½ dia, UI nível 2). Melhor fazer junto da refatoração do Início. |
| 2. Transição entre telas | Fade + leve deslocamento (150–200 ms) ao trocar de rota no shell. Opção A: `src/app/template.tsx` com `motion.div`. Opção B: View Transitions do Next 16 (`experimental.viewTransition`), mais leve, mas experimental. | `src/app/template.tsx` (novo) ou `next.config.ts` | Baixo a médio (½–1 dia; testar com SSE e o foco do `use-restore-focus`). |
| 3. Micro-interações | Botão: `active:scale-[.97]` em `ActionButton` e `Botao`. Cartões: elevação no hover (já existe em `.tile`). Confirmações: check animado no toast de "salvo" e no fechamento de comanda; contagem do valor no `EarningsHeroTile`. | `src/components/v3/action-button.tsx`, `src/features/cadastros/components/pecas.tsx`, `src/components/v3/undo-toast.tsx`, `src/components/v3/earnings-hero-tile.tsx` | Baixo (1 dia, nível 2 porque mexe no kit compartilhado; regravar a baseline visual do `/dev/kit` com aprovação). |
| 4. Carregamento | Esqueleto padrão no `ReadStateView` em vez de texto "carregando". | `src/components/v3/read-state-view.tsx` | Baixo (½ dia, nível 2). |

Regras: tudo dentro de `MotionConfig reducedMotion="user"` ou da regra CSS global, duração ≤ 250 ms nas interações, sem animar valores de dinheiro durante a digitação e sem atrasar ações (a animação nunca bloqueia o clique). Antes, remover a biblioteca duplicada (L-04).

## 5. Fotos dos serviços

**Como a gestora sobe hoje:** Cadastros › Serviços › abrir o serviço (só no computador) › "Fotos da vitrine · até 3". O serviço precisa estar salvo antes. O botão "Adicionar foto" fica desabilitado até marcar "Tenho autorização de quem aparece nas fotos". Aceita JPG, PNG ou WebP de até 10 MB; o servidor converte para WebP 1280×1600 (proporção 4:5). Remover manda a foto para a lixeira com "desfazer" de 30 dias. Comprovado na navegação: botão travado sem autorização, aviso "A foto passa de 10 MB" e envio aceito com miniatura (`fluxo-servico-foto-enviada-d1280.png`).

**Onde aparece:** na vitrine pública `/<slug>/agendar` (capa do cartão e carrossel na folha do serviço), na escolha do serviço, em "Minha reserva" e na tabela de Cadastros (miniatura + aviso "N serviços sem foto"). Sem foto, aparece o gradiente da categoria (dois tons só: unhas ou "resto").

**O que falta para o piloto:**

1. Projeto Supabase do ambiente final com `servicos` (público) e `servicos-lixeira` (privado) — B-02.
2. `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no mecanismo de segredos da VPS, e o app recusando subir sem elas — B-02.
3. Cron diário: `bun run scripts/expurgar-fotos-removidas.ts` com `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, alertando quando o código de saída for diferente de 0 (OPS-03).
4. As fotos reais do salão, com autorização de quem aparece (decisão/dado do Thyago e da gestora).
5. Atualização imediata da vitrine (D-03), escolha da capa (D-12) e descrição (D-06).

## 6. Cadastro do salão

### Como é hoje

| O quê | Onde | Campos | Observações |
| --- | --- | --- | --- |
| Salão | Onboarding passo 1 e Configurações › Salão | nome, WhatsApp, endereço, como chegar, comodidades, Instagram, slug/link, fuso | |
| Horário e feriados | Onboarding passo 2 e Configurações › Horários e feriados | abre/fecha por dia da semana; feriados fechados ou com horário especial | |
| Agenda online | Configurações › Agenda online | janela de reserva (padrão 60 dias), antecedência mínima (120 min), limite para cancelar pelo link (24 h), lista de espera (ativa, prazo de 30 min) | |
| Dinheiro | Configurações › Dinheiro | troco inicial da gaveta, categorias de despesa | |
| Serviços | Onboarding passo 3 (modelos prontos por área, só o preço é editável) e Cadastros › Serviços | nome (até 80), categoria (texto livre, até 40), preço, duração ("45 min", "1h30"), régua, quem faz, adicionais, até 3 fotos | só no computador; sem descrição (D-06) |
| Réguas | Cadastros › Réguas | nome, A salão / B produto / C execução, soma 100% | onboarding cria a padrão 30/20/50 |
| Profissionais | Onboarding passo 4 (nome, WhatsApp, e-mail, serviços) e Cadastros › Equipe | nome, WhatsApp, especialidade, chave Pix, apelido do link, vínculo (comissionada/sublocada), aluguel mensal e dia de vencimento, regra de repasse (diária/semanal/quinzenal/mensal, dia, hora), serviços que faz | |
| Acesso ao app | Cadastros › Equipe › Acesso | e-mail → link de convite de 48 h, enviado pelo WhatsApp (`wa.me`) | recepcionista em Configurações › Acessos |
| Escala | Configurações › Escala da equipe | horário por dia da semana para cada profissional, folgas e férias | escala vazia usa o horário do salão |

**Armadilhas para quem for cadastrar:**

- Um profissional comissionado só aparece na vitrine para um serviço se o serviço tiver **régua** vinculada (`PrismaVitrineV3.ts:20`). Serviço sem régua some do agendamento público para as comissionadas.
- Preço em centavos e régua em centésimos de ponto no banco (`precoBase` 9000 = R$ 90; régua 5000 = 50%).
- Telefone não é identidade única: não fundir pessoas pelo número (OPS-03).

### O que falta para cadastrar 20–40 serviços e 5–10 profissionais rápido e conferido

1. **Script de importação com dry-run (B-01):** lê as três planilhas (`modelo-cadastro-reguas.csv`, `modelo-cadastro-servicos.csv`, `modelo-cadastro-profissionais.csv`), valida tudo e imprime um relatório: linhas aceitas, erros por linha, nomes duplicados (sem diferenciar acento e maiúscula), serviço sem régua, profissional sem serviço, soma de régua ≠ 100, escala fora do horário do salão. Só grava com `--aplicar` e confirmação do destino (AC-OPS3.1), de forma idempotente (rodar de novo não duplica). Não cria acesso: os convites continuam sendo enviados pela tela.
2. **Conferência pela gestora:** o relatório do dry-run vira uma lista legível (serviço, preço, duração, quem faz) que a gestora assina antes de gravar (OPS-03).
3. **Fotos depois da importação:** pela tela, serviço a serviço (exige autorização); a importação pode no máximo apontar os nomes dos arquivos.
4. **Sem script:** cadastro manual assistido. Estimativa: ~3–5 min por serviço e ~5–8 min por profissional com escala, ou seja, 2–4 h para o salão inteiro, sem conferência automática.

### Planilhas-modelo

Separador `;` (abre direto no Excel/Numbers em português). Apague as linhas de exemplo.

- `docs/quality/mapa-pre-vps/modelo-cadastro-reguas.csv`: `nome`, `salao_pct`, `produto_pct`, `execucao_pct` (inteiros que somam 100).
- `docs/quality/mapa-pre-vps/modelo-cadastro-servicos.csv`:
  - `nome`\* (até 80) e `categoria` (até 40; ex.: Cabelo, Unhas).
  - `preco`\* (ex.: `90,00`) e `duracao`\* (ex.: `45 min`, `1h30`; máximo 24 h).
  - `descricao_vitrine`.
  - `regua`\* (nome igual ao da planilha de réguas).
  - `profissionais` (nomes ou apelidos separados por `|`) e `adicionais` (separados por `|`).
  - `fotos` (até 3 arquivos separados por `|`; a primeira é a capa) e `autorizacao_fotos` (`sim`/`nao`).
  - `ativo` e `observacao`.
- `docs/quality/mapa-pre-vps/modelo-cadastro-profissionais.csv`:
  - `nome`\*, `apelido_link` (minúsculas, sem espaço nem acento), `whatsapp` e `email_acesso` (para o convite).
  - `especialidade` e `vinculo`\* (`comissionada` ou `sublocada`).
  - `aluguel_mensal` e `aluguel_vence_dia` (só sublocada), e `chave_pix`.
  - Repasse: `repasse_frequencia` (`diaria`/`semanal`/`quinzenal`/`mensal`), `repasse_dia_semana`, `repasse_dias_mes` (ex.: `5|20`) e `repasse_hora`.
  - `servicos` (nomes separados por `|`).
  - `seg` … `dom` (`09:00-18:00` ou `folga`; preencher os 7 dias) e `observacao`.

\* obrigatório.

## 7. Lotes de execução propostos

| Lote | Achados | Quem · nível | Slot | Paralelo com |
| --- | --- | --- | --- | --- |
| **L1 — Correções rápidas de tela** | D-01 (parte UI), D-05, D-09, D-10, L-01, L-02 | Claude `sonnet` · 1–2 | 4 | L2, L3 |
| **L2 — Backend pequeno sem dinheiro** | D-01 (validação da data), D-03, D-04, D-08, B-02 (readiness falha sem config em produção) | Codex `gpt-6.1-terra` · 2 | 5 | L1, L3 |
| **L3 — Importação com dry-run (B-01)** | script `scripts/importar-cadastro.ts` + testes no PostgreSQL, validação da soma da régua (L-08) e conversão de unidades (L-09) | Codex `gpt-6.2-sol` high · 3, com revisão `opus` | 6 | L1, L2 (não toca schema; se precisar de CHECK novo, vira item próprio de DB-A) |
| **L4 — Coerência do dinheiro na tela** | D-02 | Claude · 2 (sobe para 3 se tocar a consulta) | 4, depois do L1 | — |
| **L5 — Fechar cadastro público** | B-03 (e L-07 se Thyago quiser) | Codex · 3, revisão `opus` | 7 | L1, L4 |
| **L6 — Acabamento e animação** | D-06, D-07, D-11, D-12, plano da seção 4, L-03, L-04, L-06 | Claude · 2 | depois do L1 | junto da refatoração adiada de Início e Agenda |
| **Ops (sem código)** | B-02 (buckets, segredos, cron), D-13 (auditoria de dependências), HTTPS da VPS, ENV-A/BKP-A/REL-A do OPS-03 | CTO + Thyago | — | — |

Ordem sugerida: L1 + L2 + L3 em paralelo → L4 e L5 → Ops na VPS → ensaio REL-A com os dados importados → L6 (pode ficar para a primeira semana do piloto).

## 8. Depende de decisão ou dado do Thyago

1. **Cadastro:** escrever o script de importação (L3) ou cadastrar à mão com a planilha como roteiro?
2. **Cadastro público:** fechar "Criar Conta" no piloto (B-03)?
3. **Dinheiro na tela:** o "Recebido hoje" do Início deve incluir o aluguel da sublocada (D-02)?
4. **Dados do salão:** as três planilhas preenchidas, horário e feriados, regras da agenda online (janela, antecedência, cancelamento, lista de espera), troco inicial, e-mails de acesso de cada pessoa.
5. **Fotos:** projeto Supabase do ambiente final, buckets e as fotos com autorização.
6. **VPS:** domínio, HTTPS, onde ficam os segredos e quem recebe o alerta do cron de expurgo (OPS-03 ENV-A).
7. **Animação:** aprovar o plano da seção 4 e a transição entre telas (opção A ou B).
