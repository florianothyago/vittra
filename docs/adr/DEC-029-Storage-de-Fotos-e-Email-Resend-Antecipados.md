---
tags: [fechou, adr, dec-029, storage, email, resend, supabase]
created: 2026-10-29
updated: 2026-10-29
status: vigente
---

# DEC-029 — Armazenamento de fotos (Supabase Storage) e e-mail (Resend) antecipados

> **Objetivo deste documento:** Antecipar ao MVP duas peças antes previstas para depois: fotos dos serviços na vitrine (`BR-CAD-006`) e envio de e-mail (`BR-MSG-006`), sem antecipar a troca de autenticação (`D-03`).

**Status:** Vigente — aprovada por Thyago em 2026-10-29 ("todas decisoes estao de acordo").


> **Atualização de 2026-12-22:** o local das fotos foi substituído pela [DEC-033](DEC-033-Fotos-no-Disco-da-VPS.md). A decisão sobre o Resend continua vigente.

---

## 1. Contexto e Problema
- A vitrine v3 mostra 1 a 3 fotos por serviço; serviço sem foto não aparece na vitrine pública (`BR-CAD-006`).
- O MVP envia confirmação e recibo também por e-mail (`BR-MSG-006`).
- A autenticação continua própria (`DEC-008`); migrar para Supabase Auth segue pendente (`D-03`) e não pode ser arrastada junto.

## 2. Decisão Técnica
1. **Fotos no Supabase Storage**, só o serviço de arquivos (sem Supabase Auth):
   - Bucket `servicos` com leitura pública só das fotos publicadas; caminho `salons/{salonId}/servicos/{servicoId}/{uuid}.webp`.
   - Envio pelo servidor: a rota valida papel `gestor`, tenant e limite de 3 fotos, converte com `sharp` para WebP 4:5 (até 1600 px) e grava; a chave de serviço do Supabase fica só no servidor (`.env`).
   - Declaração de autorização de imagem registrada com data e autora (`BR-CAD-006`).
   - Decisão de Thyago em 2026-11-22. Na remoção, a foto sai da consulta da vitrine e o objeto é movido para o bucket privado `servicos-lixeira`, com o mesmo caminho. Antes de 30 dias, a operação interna de desfazer move o objeto de volta e ocupa uma posição livre do serviço.
   - Novos uploads usam `Cache-Control: no-store`. O link público deixa de servir o objeto na origem após a mudança de bucket. Cópias já no cache da rede de distribuição do Supabase podem levar até 60 segundos para expirar com Smart CDN. [Documentação do Supabase](https://supabase.com/docs/guides/storage/cdn/smart-cdn).
   - Passados 30 dias, o script de expurgo apaga o objeto da lixeira e exclui o registro. A execução é agendada na implantação conforme [OPS-03](../specs/mvp-v3/operations/OPS-03-IMPLANTACAO-NO-SALAO.md).
   - Porta `ArmazenamentoDeFotos` no módulo `catalogo`; adaptador `SupabaseStorageFotos`; teste com adaptador em memória.
2. **E-mail pelo Resend, direto do Fechou** (não passa pelo n8n):
   - Canal `EMAIL` na outbox (`BR-MSG-003`), mesmo fluxo de idempotência e status.
   - Adaptador `ResendEmailGateway` no módulo `comunicacao`; remetente do domínio do Fechou com nome do salão; link de descadastro em todo e-mail não transacional.
   - Retorno de entrega/devolução por webhook assinado do Resend → `ENTREGUE` / `FALHOU`.
3. **Sem contas reais até OK de Thyago:** chaves vão no `.env` local colado por Thyago; envio real só para o e-mail dele em teste.

## 3. Regras de Conformidade para Agentes (`DO` / `DON'T`)
- **DO:** Isolar Storage e Resend atrás de portas; os testes usam adaptadores em memória.
- **DO:** Exigir `salonId` no caminho do arquivo e validar posse do `servicoId` (`BR-TEN-002`).
- **DON'T:** Expor a chave de serviço do Supabase no navegador nem gerar URL de envio sem validar papel e tenant.
- **DON'T:** Usar este ADR para iniciar Supabase Auth, migração de usuários ou recuperação de senha (`D-03` segue aberta).

## 4. Verificação Automatizada
- Testes de caso de uso: 4ª foto recusada; foto de outro salão → `403`; serviço sem foto fora da vitrine pública.
- Testes do canal `EMAIL`: cliente sem e-mail não gera envio; replay do webhook do Resend sem efeito; descadastro respeitado.
- `ARCH-002`: casos de uso não importam o SDK do Supabase nem do Resend.
