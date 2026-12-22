---
tags: [fechou, vittra, adr, dec-033, storage, fotos, backup]
created: 2026-12-22
updated: 2026-12-22
status: vigente
---

# DEC-033 — Fotos dos serviços no disco da VPS

> **Objetivo deste documento:** Trocar o local das fotos dos serviços, do Supabase Storage para um volume da VPS, com cópia de segurança no Google Drive.

**Status:** Vigente — decisão de Thyago em 2026-12-22. Substitui o item 1 da [DEC-029](DEC-029-Storage-de-Fotos-e-Email-Resend-Antecipados.md) quanto ao local dos arquivos.

---

## 1. Contexto e Problema
- O Supabase seria usado só para guardar fotos. O banco e a autenticação já ficam na VPS.
- Nenhuma foto foi gravada no Supabase, então não há migração.
- O Google Drive foi avaliado para exibir as fotos e descartado: não foi feito para servir imagens de site e prenderia a vitrine a uma conta pessoal.

## 2. Decisão Técnica
1. `FECHOU_STORAGE_MODE=disco` grava em `FECHOU_FOTOS_DIR`, no volume `fotos`, compartilhado por `app` e `ops`.
2. A área `publicas` é servida por `GET /api/fotos/...`. A área `lixeira` nunca é servida.
3. Continuam valendo o caminho por salão, o limite de 3 fotos, a declaração de autorização, a lixeira de 30 dias e o expurgo.
4. A resposta usa `Cache-Control: no-cache`: o navegador confirma se a foto ainda está publicada antes de reutilizar a cópia.
5. O backup copia o volume depois do dump do banco.
6. O adaptador do Supabase permanece no código como alternativa, sem uso no Compose.

## 3. Consequências
- App e fotos ficam no mesmo servidor. A recuperação depende do backup externo.
- O volume prende o app a um servidor. Várias réplicas em máquinas diferentes exigiriam armazenamento compartilhado.
- As fotos ocupam disco da VPS e precisam entrar no acompanhamento de espaço.

## 4. Regras para Agentes (`DO` / `DON'T`)
- **DO:** Validar o caminho pelo padrão de `DiscoFotos` antes de tocar no disco.
- **DON'T:** Montar `FECHOU_FOTOS_DIR` sem volume persistente: a próxima publicação apagaria as fotos.
- **DON'T:** Servir a pasta inteira por proxy ou `public/`, o que exporia a lixeira.

## 5. Verificação Automatizada
- `src/modules/catalogo/infrastructure/__tests__/DiscoFotos.test.ts`: gravação, lixeira, caminhos maliciosos e rota pública.
- `tests/health.test.ts`: prontidão com a pasta ausente ou inválida.
