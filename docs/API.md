---
title: Fechou - API Reference & RBAC Matrix
type: reference
status: current
knowledge_kind: fact
project: Fechou
area: api
created: 2026-07-21
updated: 2026-10-19
source_of_truth: codebase
tags: [fechou, api, authorization, rbac]
---

# API Reference & RBAC Matrix

> **Objetivo deste documento:** Documentar o contrato HTTP de todos os **39 Route Handlers atuais** do repositório (`src/app/api/**`), as **5 novas rotas de CRM/Comunicação (`DEC-025`)** e a matriz de controle de acesso baseada em papéis (RBAC) aplicada por [`src/lib/authz.ts`](../src/lib/authz.ts) e [`src/middleware.ts`](../src/middleware.ts), organizados pelos 6 subdomínios da [`DEC-024`](adr/DEC-024-Monolito-Modular-Clean-Hexagonal.md) e [`DEC-025`](adr/DEC-025-CRM-Ativo-Hooks-Comunicacao-e-Regras-Financeiras.md).

---

## 1. Convenções e Fronteira de Acesso

- **Base local:** `http://localhost:3000`
- **Formato:** JSON (`Content-Type: application/json`). Erros seguem o padrão `{ "erro": "mensagem" }`.
- **Autenticação:** Cookie HTTP-only `fechou-session` (JWT HS256, 7 dias).
- **Injeção de Contexto (`DEC-014`):** O middleware remove headers internos enviados pelo cliente e injeta `x-salon-id`, `x-user-id`, `x-user-email`, `x-user-role` e `x-profissional-id` a partir do token validado.
- **Legenda de Papéis (`Access` em `authz.ts`):**
  - `P` (`public`): Sem sessão exigida.
  - `A` (`authenticated`): Aceita `gestor` ou `profissional` (quando `profissional`, o handler restringe a operação ao `x-profissional-id` da sessão conforme `DEC-021`).
  - `G` (`gestor`): Exclusivo para o papel administrativo `gestor`.
  - `R` (`profissional`): Exclusivo para o portal do papel `profissional`.

### Erros Padronizados da Fronteira (`middleware.ts`)

| Status | Payload | Condição |
| :---: | :--- | :--- |
| `401` | `{ "erro": "Nao autenticado" }` | Cookie `fechou-session` ausente em rota protegida. |
| `401` | `{ "erro": "Sessao expirada" }` | Token JWT inválido ou expirado. |
| `403` | `{ "erro": "Acesso negado" }` | Papel sem permissão para o método/caminho ou rota ausente da allowlist (`deny`). |

---

## 2. Matriz de Endpoints por Subdomínio (`DEC-024`)

### 2.1. Subdomínio: `identidade` (Autenticação, Convites, Salão e Onboarding)

| Método e Caminho | Papel | Sucesso | Erros | Contrato e Observações |
| :--- | :---: | :---: | :---: | :--- |
| `POST /api/auth/register` | `P` | `200` + cookie | `400, 409, 500` | Cria `Salon` e usuário `gestor` em transação. Body: `{ nome, email, senha, nomeSalao, slug }`. |
| `POST /api/auth/login` | `P` | `200` + cookie | `400, 401, 500` | Autentica usuário e emite `fechou-session`. Body: `{ email, senha }`. Retorna `{ ok, nome, papel }`. *(Gap atual: não valida `profissional.ativo === true` no login).* |
| `POST /api/auth/logout` | `A` | `200` | - | Expira o cookie `fechou-session` e retorna `{ ok: true }`. |
| `GET /api/auth/me` | `A` | `200` | `401, 404` | Retorna dados do usuário autenticado, papel, salão e vínculo profissional. |
| `GET /api/auth/aceitar-convite` | `P` | `200` | `400, 404, 500` | Valida `?token=...` de convite e retorna nome da profissional, salão e e-mail (`DEC-023`). |
| `POST /api/auth/aceitar-convite` | `P` | `201` + cookie | `400, 404, 409, 500` | Define senha própria da profissional (`{ token, senha }`), cria `Usuario` e autentica no `/profissional`. |
| `POST /api/profissionais/convite` | `G` | `201` | `400, 401, 403, 404, 409, 500` | Gera link de convite temporário (`/aceitar-convite?token=...`) para `{ profissionalId, email }` (`DEC-023`). |
| `POST /api/profissionais/criar-acesso` | `G` | `200` | `400, 401, 403, 404, 409, 500` | Rota híbrida legada: se `senha` for omitida, duplica `/api/profissionais/convite`; se `senha` for enviada, cria `Usuario` direto. *(Candidata a unificação com `/convite` na `DEC-024`).* |
| `GET /api/configuracoes` | `G` | `200` | `404` | Retorna configurações do `Salon` (`nome`, `slug`, `tema`, `horaAbertura`, `horaFechamento`). |
| `PUT /api/configuracoes` | `G` | `200` | `400, 401, 404, 409, 500` | Atualiza `nome`, `slug`, `horaAbertura` (0–1440) e `horaFechamento` (0–1440). |
| `GET /api/onboarding/status` | `G` | `200` | - | Retorna contagens de `profissionais`, `servicos`, `reguas` e flag `completo`. |

### 2.2. Subdomínio: `catalogo` (Profissionais, Serviços, Adicionais e Réguas)

| Método e Caminho | Papel | Sucesso | Erros | Contrato e Observações |
| :--- | :---: | :---: | :---: | :--- |
| `GET, POST, PUT, DELETE /api/profissionais` | `G` | `200 / 201` | `400, 401, 404, 500` | CRUD de profissionais do salão; `DELETE ?id=...` aplica soft-delete (`ativo = false`) se não houver agendamentos pendentes. |
| `GET, POST, PUT, DELETE /api/servicos` | `G` | `200 / 201` | `400, 401, 404, 500` | CRUD de serviços do salão; `DELETE ?id=...` aplica soft-delete se não houver agendamentos pendentes. |
| `GET /api/servicos/[id]/reguas` | `G` | `200` | `404` | Lista as réguas de comissão de um serviço do tenant. |
| `POST, DELETE /api/servicos/upsell` | `G` | `201 / 200` | `400, 401, 404, 409, 500` | Vincula ou desvincula adicional (`upsell`) a um serviço. *(Gap crítico atual: `POST` com `adicionalId` não valida `salonId` nem `ativo: true` do adicional).* |
| `GET, POST, PUT, DELETE /api/adicionais` | `G` | `200 / 201` | `400, 401, 404, 500` | CRUD de adicionais (`modoComissao`: `'herda' \| 'fixo' \| 'proprio'`). `DELETE` é lógico. |
| `GET, POST, PUT, DELETE /api/reguas` | `G` | `200 / 201` | `400, 401, 404, 500` | CRUD de réguas (`tipo: 'servico' \| 'adicional'`, `percentualA + B + C === 100`). Valida ownership por `salonId`. |
| `GET /api/agendar/[slug]` | `P` | `200` | `404` | Catálogo público para agendamento por `slug` (suporta `?profissional=[id]` para Link Pessoal — `DEC-022`). |
| `GET /api/agenda/publica` | `P` | `200` | `400, 404, 500` | Lista dados públicos do salão por `?slug=...`. *(Duplica `GET /api/agendar/[slug]`).* |
| `GET /api/profissional/servicos` | `R` | `200` | `403, 404` | Lista serviços ativos que a profissional autenticada já executou em atendimentos finalizados. |

### 2.3. Subdomínio: `clientes` (Cadastro e Histórico)

| Método e Caminho | Papel | Sucesso | Erros | Contrato e Observações |
| :--- | :---: | :---: | :---: | :--- |
| `GET, POST /api/clientes` | `G` | `200 / 201` | `400, 401, 500` | Lista clientes ativos ou cria cliente no tenant (`{ nome, telefone }`). *(Nota: não há `PUT`/`DELETE` implementado).* |
| `GET /api/clientes/[id]/historico` | `G` | `200` | `404` | Retorna histórico e métricas de atendimentos do cliente no salão. |

### 2.4. Subdomínio: `agenda` (Disponibilidade, Reservas, Ciclo de Status e Bloqueios)

| Método e Caminho | Papel | Sucesso | Erros | Contrato e Observações |
| :--- | :---: | :---: | :---: | :--- |
| `GET /api/agenda/disponibilidade` | `P` | `200` | `400, 404` | Calcula slots disponíveis de 30min para `?slug=...&profissionalId=...&data=YYYY-MM-DD&duracaoServico=N`. |
| `POST /api/agendar/[slug]` | `P` | `201` | `400, 404, 409, 500` | Cria agendamento público em transação `Serializable` (`{ profissionalId, servicoId, dataHora, clienteNome, clienteTelefone, upsellIds }`). |
| `GET /api/agenda` | `G` | `200` | `401` | Lista agendamentos do salão por `?data=YYYY-MM-DD` ou `?mes=YYYY-MM`. |
| `POST /api/agenda` | `G` | `201` | `400, 401, 404, 409, 500` | Cria agendamento interno em transação `Serializable`, validando conflito e pertencimento do `clienteId` ao `salonId`. |
| `GET /api/agenda-grid` | `G` | `200` | `401, 404` | Retorna grade operacional por profissional e slots do dia (`?data=YYYY-MM-DD`). |
| `GET /api/agenda/dia` | `G` | `200` | `400` | Lista agendamentos detalhados de um dia (`?data=YYYY-MM-DD`). |
| `GET /api/agenda/mes` | `G` | `200` | `400` | Retorna dias com agendamento no intervalo `?inicio=YYYY-MM-DD&fim=YYYY-MM-DD`. |
| `PUT /api/agenda/reagendar` | `G` | `200` | `400, 404, 409, 500` | Reagenda atendimento `agendado` (`{ agendamentoId, novaData, novaHora, observacoes? }`). *(Gap atual: executa sem transação `Serializable`).* |
| `PUT /api/agenda/cancelar` | `A` | `200` | `400, 401, 403, 404, 500` | Cancela agendamento `agendado`. Se `role === 'profissional'`, exige que o agendamento pertença ao `x-profissional-id` (`DEC-021`). |
| `PUT /api/agenda/no-show` | `G` | `200` | `400, 404, 500` | Marca agendamento `agendado` como `nao_compareceu`. |
| `POST /api/agenda/bloqueio` | `A` | `201` | `400, 401, 404, 409, 500` | Cria bloqueio (`duracaoMinutos` 1..1440). Se `profissional`, força o próprio `profissionalId`. *(Gap atual: sem transação `Serializable` e cria cliente dummy).* |
| `POST /api/profissional/bloqueio` | `R` | `201` | `400, 401, 404, 409, 500` | Cria bloqueio para a profissional autenticada. *(Duplica `POST /api/agenda/bloqueio`; a unificar na `DEC-024`).* |
| `GET /api/profissional/agenda` | `R` | `200` | `400, 403, 404` | Consulta agenda individual da profissional por `?data=YYYY-MM-DD` ou `?inicio=...&fim=...` (máx. 366 dias). |

### 2.5. Subdomínio: `financeiro` (Fechamento, Saldos, Repasse e Relatórios)

| Método e Caminho | Papel | Sucesso | Erros | Contrato e Observações |
| :--- | :---: | :---: | :---: | :--- |
| `POST /api/atendimentos/fechar` | `A` | `200` | `400, 401, 403, 404, 409, 500` | Fecha atendimento `agendado` (`{ agendamentoId, formaPagamento, reguaNome?, valorCobrado?, valorGorjeta?, fornecedorPrincipalId?, assistenteId?, taxaAssistente?, expectedPreviewVersion? }`), calcula comissões via `ComissionEngine` e grava pagamento, comissões, ledger e saldo. Se `role === 'profissional'`, restringe aos próprios atendimentos (`DEC-021`). Se `expectedPreviewVersion` divergir na primeira mutação, retorna `409 PREVIEW_SUPERADA`. |
| `POST /api/atendimentos/previa` | `A` | `200` | `400, 401, 403, 404, 409, 500` | Calcula prévia autorizada do fechamento (`FIN-PREVIEW`, `Cache-Control: private, no-store`) sem persistir pagamento/ledger/recibo. Retorna `{ agendamentoId, unit: 'BRL', valorServicos, valorGorjeta, valorTotal, descontoAplicado, distribuicao, previewVersion }`. |
| `GET /api/atendimentos/[id]/fechamento` | `A` | `200` | `401, 403, 404` | Consulta contexto privado de fechamento/recuperação (`CLOSING-CONTEXT`, `Cache-Control: private, no-store`) para gestora ou profissional da própria comanda. |
| `GET /api/saldos` | `G` | `200` | - | Lista saldos a pagar por profissional do salão e `totalGeral`. |
| `POST /api/saldos/pagar` | `G` | `200` | `400, 401, 403, 404, 409, 500` | Registra repasse financeiro (`{ profissionalId, valor }`), abate `SaldoProfissional` e grava saída no `Ledger`. |
| `GET /api/historico` | `G` | `200` | - | Histórico de atendimentos finalizados por `?data=YYYY-MM-DD` ou `?periodo=semana\|mes\|ano`. |
| `GET /api/resumo` | `G` | `200` | - | Resumo financeiro do dia (`faturamentoBruto`, `totalComissaoProfissional`, `lucroSalao`, `formas`, `aluguelMensal`). |
| `GET /api/profissional/me` | `R` | `200` | `403, 404` | Perfil, salão, resumo de atendimentos e `saldoAPagar` da profissional autenticada. |

### 2.6. Subdomínio: `comunicacao` e Rotas de CRM Ativo (`Planejadas na DEC-025 — WP-006 / WP-007`)

| Método e Caminho | Papel | Sucesso | Erros | Contrato e Observações |
| :--- | :---: | :---: | :---: | :--- |
| `GET /api/clientes/reativacao` | `G` | `200` | `401` | Lista fila diária de clientes elegíveis para reativação (`RetentionPolicy`: média histórica $\ge 2$ visitas ou fallback 60 dias, filtrada por `BR-CRM-004`). |
| `POST /api/crm/reativacao/disparar` | `G` | `200` | `400, 401, 422` | Dispara mensagens de reativação (individual ou lote) via Webhook plugável e retorna links `wa.me` de fallback. |
| `GET, POST /api/crm/mensagens` | `G` | `200 / 201` | `400, 401, 404` | Consulta histórico auditável (`MensagemDisparo`) ou envia mensagem direta para cliente do salão. |
| `GET, POST /api/crm/campanhas` | `G` | `200 / 201` | `400, 401` | Lista ou cria/dispara campanha promocional para clientes elegíveis (respeitando cooldown de 15 dias, agendamento futuro e opt-out). |
| `POST /api/crm/lembretes/processar` | `G` | `200` | `401` | Processa e dispara hooks `agendamento.lembrete` para agendamentos `'agendado'` das próximas 24h. |

### 2.7. Infraestrutura e Rotas Bloqueadas pela Allowlist

| Método e Caminho | Papel | Status Efetivo | Observação |
| :--- | :---: | :---: | :--- |
| `GET /api/health` | `P` | `200` ou `503` | Prontidão: `SELECT 1` no PostgreSQL e, em produção, presença de `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`. Se faltar configuração, retorna `503` com `storage: "error"` e registra no servidor quais variáveis faltam; não valida conectividade nem buckets. Com `FECHOU_STORAGE_MODE=disco`, exige que `FECHOU_FOTOS_DIR` aceite gravação. |
| `GET /api/fotos/salons/{salonId}/servicos/{servicoId}/{uuid}.webp` | `P` | `200`, `304` ou `404` | Foto publicada de um serviço no modo `disco`. Fotos na lixeira respondem `404`. |
| `GET /api` | `deny` | `403` | Boilerplate sem uso; bloqueado pela allowlist de `authz.ts`. |
| `GET /api/debug` | `deny` | `403` | Diagnóstico de memória/uptime; bloqueado pela allowlist em `authz.ts`. |

## Atualização de fechamento/identidade — 2026-10-27

`GET /api/atendimentos/[id]/fechamento` é privado, para gestora ou profissional. Exige identidade atual; profissional só consulta seu atendimento. Contexto `{id,client,service,serviceId,price,additions,status}`, no-store, inclui finalizados/históricos; price em BRL é referência atual de catálogo, não prévia/recibo.403 para sessão revogada e404 para atendimento ausente/fora do escopo.

As cinco mutações financeiras (fechar, pagar, despesa, estorno e caixa) verificam o ator atual na própria transação Serializable antes de consultar/devolver recibo. As leituras de financeiro e o novo contexto também verificam identidade atual. Isso cobre o módulo financeiro; não representa conclusão da adoção da política em todos os demais módulos.
