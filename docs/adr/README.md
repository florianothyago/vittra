---
tags: [fechou, adr, decisions, architecture, governance]
created: 2026-10-19
updated: 2026-10-29
status: vigente
---

# Catálogo de ADRs — Architecture Decision Records (Fechou)

> **Objetivo deste documento:** Servir como índice central e padrão MADR (*Markdown Architectural Decision Records*) para todas as decisões arquiteturais do **Fechou** (`DEC-001` a `DEC-033`), orientando agentes de IA a carregar apenas a ADR relevante para sua tarefa e fornecendo critérios de verificação automatizada (*Fitness Functions*).

---

## 1. Anatomia Padrão de uma ADR para Implementação Agêntica

Toda ADR no Fechou segue 5 blocos obrigatórios para evitar ambiguidade em agentes:
1. **Metadados e Status:** `Vigente` | `Superseded por DEC-XXX` | `Proposta`.
2. **Contexto e Problema:** Qual dor técnica ou de domínio motivou a decisão.
3. **Decisão Técnica:** A regra arquitetural aprovada sem espaço para dupla interpretação.
4. **Regras de Conformidade para Agentes (`DO` / `DON'T`):** O que o código deve fazer e o que é estritamente proibido.
5. **Verificação Automatizada (*Fitness Function* / Testes):** Qual teste (`ARCH-*`, unitário ou integração) comprova que a ADR está sendo respeitada.

---

## 2. Índice Geral de Decisões (`DEC-001` a `DEC-033`)

| ID | Título da Decisão | Status | Arquivo de Especificação | Verificação Principal |
| :--- | :--- | :--- | :--- | :--- |
| **`DEC-001`** | Isolamento Multi-Tenant via Row-Level `salonId` | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `ARCH-006` + Testes Cross-Tenant |
| **`DEC-002`** | Imutabilidade do Ledger Financeiro (`Transacao`) | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | Testes de Estorno (`RF-FIN-004`) |
| **`DEC-003`** | Precisão Monetária com `Decimal(10, 2)` | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | Schema Prisma + `ComissionEngine` |
| **`DEC-004`** | Motor de Comissões Isolado no Domínio | *Superseded por [`DEC-024`](DEC-024-Monolito-Modular-Clean-Hexagonal.md)* | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `ARCH-001` |
| **`DEC-005`** | Transações `Serializable` com Retry em Conflitos | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `ARCH-005` + Concorrência PostgreSQL |
| **`DEC-006`** | Rate Limiting em Memória com Fallback Seguro | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `rate-limit.test.ts` |
| **`DEC-007`** | Design System *Rose Luxury* em Tailwind CSS v4 | *Superseded por [`DEC-028`](DEC-028-Design-System-v3-e-Fidelidade-ao-Lab.md)* | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | Revisão de `src/app/globals.css` |
| **`DEC-008`** | Sessão Stateless com JWT `jose` no Edge Middleware | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `middleware.rbac.test.ts` |
| **`DEC-009`** | Agendamento Público Sem Senha (Identificação por Telefone) | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | Testes de Reserva Pública |
| **`DEC-010`** | Exclusão Lógica (`ativo: false`) em Cadastros Mestres | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `ARCH-006` + Testes de Soft-Delete |
| **`DEC-011`** | Horário Civil Codificado em Componentes UTC (Wall-Clock) | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `agenda-time.test.ts` |
| **`DEC-012`** | Profissional Sublocada com Flag `geraFinanceiro` | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `ComissionEngine.test.ts` |
| **`DEC-013`** | Adicionais (Upsells) com 3 Modos de Comissão | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `ComissionEngine.test.ts` |
| **`DEC-014`** | Contexto de Sessão Injetado via Headers pelo Middleware | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `ARCH-006` |
| **`DEC-015`** | Validação de Senha com `bcryptjs` | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | Testes de Auth |
| **`DEC-016`** | Máquina de Estados Estrita para `Agendamento.status` | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | Testes de Status da Agenda |
| **`DEC-017`** | Separação de Responsabilidades em `src/lib` vs `src/domain` | *Superseded por [`DEC-024`](DEC-024-Monolito-Modular-Clean-Hexagonal.md)* | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | `ARCH-001` a `ARCH-004` |
| **`DEC-018`** | Governança Documental e Fontes de Verdade | **Vigente** | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | [`Documentation-Model.md`](../Documentation-Model.md) |
| **`DEC-019`** | Portal Profissional Inicialmente Consultivo | *Superseded por [`DEC-021`](DEC-021-Autonomia-Portal-Profissional.md)* | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | — |
| **`DEC-020`** | Proposta de Visão de Produto Centrada no Atendimento | *Consolidada em [`DEC-025`](DEC-025-CRM-Ativo-Hooks-Comunicacao-e-Regras-Financeiras.md)* | [`DEC-001-a-020-Fundacao.md`](DEC-001-a-020-Fundacao.md) | [`PRD.md`](../product/PRD.md) |
| **`DEC-021`** | Autonomia Operacional e Financeira no Portal da Profissional | **Vigente** | [`DEC-021-Autonomia-Portal-Profissional.md`](DEC-021-Autonomia-Portal-Profissional.md) | Testes RBAC e Ownership (`403`) |
| **`DEC-022`** | Agendamento Público Híbrido (Link Master vs. Link Pessoal) | **Vigente** | [`DEC-022-Agendamento-Publico-Link-Master-Pessoal.md`](DEC-022-Agendamento-Publico-Link-Master-Pessoal.md) | Testes de Disponibilidade e Reserva |
| **`DEC-023`** | Onboarding Self-Service de Profissionais via Link de Convite | **Vigente** | [`DEC-023-Onboarding-Convite-Profissional.md`](DEC-023-Onboarding-Convite-Profissional.md) | Testes de Convite (`purpose: 'invite'`) |
| **`DEC-024`** | Monolito Modular com Camadas Clean/Hexagonal por Subdomínio | **Vigente** | [`DEC-024-Monolito-Modular-Clean-Hexagonal.md`](DEC-024-Monolito-Modular-Clean-Hexagonal.md) | `ARCH-001` a `ARCH-006` |
| **`DEC-025`** | CRM Ativo, Hooks de Comunicação e Regras de Gorjeta e Taxa Bruta | **Vigente** | [`DEC-025-CRM-Ativo-Hooks-Comunicacao-e-Regras-Financeiras.md`](DEC-025-CRM-Ativo-Hooks-Comunicacao-e-Regras-Financeiras.md) | Testes de `clientes`, `comunicacao` e `financeiro` |
| **`DEC-026`** | WhatsApp pela API oficial com coexistência e n8n na borda | *Provedor substituído por [`DEC-032`](DEC-032-WhatsApp-via-Evolution-API.md); n8n na borda e contratos seguem vigentes* | [`DEC-026-WhatsApp-Oficial-Coexistencia-e-n8n-na-Borda.md`](DEC-026-WhatsApp-Oficial-Coexistencia-e-n8n-na-Borda.md) | Testes HMAC/idempotência das rotas `/api/integracoes/*` |
| **`DEC-027`** | Papel de recepcionista e projeção de dados por papel | **Vigente** | [`DEC-027-Papel-Recepcionista-e-Projecao-por-Papel.md`](DEC-027-Papel-Recepcionista-e-Projecao-por-Papel.md) | Testes RBAC + testes de projeção por chave |
| **`DEC-028`** | Design system v3 e fidelidade ao lab | **Vigente** | [`DEC-028-Design-System-v3-e-Fidelidade-ao-Lab.md`](DEC-028-Design-System-v3-e-Fidelidade-ao-Lab.md) | Teste de tokens + capturas e axe por marco |
| **`DEC-029`** | Fotos no Supabase Storage e e-mail pelo Resend antecipados | **Vigente** | [`DEC-029-Storage-de-Fotos-e-Email-Resend-Antecipados.md`](DEC-029-Storage-de-Fotos-e-Email-Resend-Antecipados.md) | Testes de porta com adaptador em memória |
| **`DEC-030`** | Canal de eventos ao vivo por salão (SSE) e cache no cliente | **Vigente** | [`DEC-030-Canal-de-Eventos-ao-Vivo-por-Salao.md`](DEC-030-Canal-de-Eventos-ao-Vivo-por-Salao.md) | Testes da rota `/api/eventos` e do mapa evento → chaves |
| **`DEC-031`** | Método de telas: catraca, ficha e prova automática | **Vigente** | [`DEC-031-Metodo-de-Telas-Catraca-Ficha-e-Prova.md`](DEC-031-Metodo-de-Telas-Catraca-Ficha-e-Prova.md) | `npm run test:ui` |
| **`DEC-032`** | WhatsApp pela Evolution API (substitui 360dialog e API oficial) | **Vigente** | [`DEC-032-WhatsApp-via-Evolution-API.md`](DEC-032-WhatsApp-via-Evolution-API.md) | Mesmos testes HMAC/idempotência da `DEC-026` |
| **`DEC-033`** | Fotos dos serviços no disco da VPS (substitui o Supabase Storage da `DEC-029`) | **Vigente** | [`DEC-033-Fotos-no-Disco-da-VPS.md`](DEC-033-Fotos-no-Disco-da-VPS.md) | `DiscoFotos.test.ts` e `tests/health.test.ts` |
