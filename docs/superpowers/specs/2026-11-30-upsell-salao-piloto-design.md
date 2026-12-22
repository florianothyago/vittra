---
title: Vittra - Upsells do salão piloto, validação com a gestora
type: explanation
status: proposed
knowledge_kind: hypothesis
project: Fechou
area: domain
created: 2026-11-30
updated: 2026-12-22
source_of_truth: false
tags: [fechou, catalogo, upsell]
---

# Upsells do salão piloto: validação com a gestora (desenho, 2026-11-30)

> **Objetivo deste documento:** propor como classificar o catálogo do salão piloto em serviços e extras e validar a proposta com a gestora. Nada aqui está implementado ou aprovado por ela. Os dados que identificam o salão ficam fora do repositório.

## Por quê

No catálogo do salão piloto (planilha mantida fora do repositório, 120 itens) tudo é serviço avulso. O Thyago quer separar o que pode ser upsell e ligar cada upsell aos serviços principais onde ele entra, para o Fechou oferecer o extra no meio do agendamento, quando a cliente escolhe o serviço, e aumentar o ticket. Quem confirma é a gestora do salão, pelo celular.

## Objetivo e limites

- Objetivo: o catálogo inteiro (120 itens) classificado em três tipos, cada extra ligado aos serviços principais onde aparece:
  - **Serviço:** aparece na lista inicial do agendamento.
  - **Extra:** não aparece na lista inicial; é oferecido no meio do agendamento, depois que a cliente escolhe o serviço ("Quer uma hidratação? +R$X, +Y min, total Z min").
  - **Os dois:** aparece na lista inicial e também é oferecido como extra.
- Tirar os extras da lista inicial deixa a escolha da cliente mais curta; os itens "os dois" continuam vendendo na lista inicial.
- Tudo vem pré-classificado como proposta; a gestora confirma ou troca.
- Fora do escopo: preço faltante, duplicados, preço por profissional, reorganizar categorias.
- Antiobjetivo: fixar regra que a gestora não validou.

## Abordagens

- A. Mensagem de texto no WhatsApp: simples, mas lista longa cansa e a resposta vem solta.
- **B. Página no celular (escolhida pelo Thyago):** um card por candidato com as sugestões já marcadas; no fim, um botão monta o resumo e abre o WhatsApp para ela mandar ao Thyago. Resposta padronizada.
- C. Planilha do Google: ruim no celular.

## Como funciona a página

- Página estática, publicada como Artifact privado. O Thyago revisa antes de compartilhar.
- Topo: explicação curta dos três tipos, com exemplo.
- Itens agrupados por área (Unhas, Pés, Cabelo, Sobrancelha e cílios, Rosto, Corpo e massagem), cada grupo recolhível.
- Cada item: nome, preço e tempo, três botões (Serviço / Extra / Os dois) com a proposta já marcada. Se Extra ou Os dois: lista dos serviços da área para marcar onde ele é oferecido, com a sugestão já marcada. Campo de observação opcional.
- Combos (serviço + extra num nome só, ex.: Design + Henna) vêm sinalizados com a pergunta se o extra vira item separado.
- Botão final: monta o texto só com o que ela mudou em relação à proposta e abre `https://wa.me/?text=...` (ela escolhe o contato). Sem servidor, sem login, sem guardar dado.
- Sem dado pessoal de cliente na página.

## No Fechou (depois da validação)

- Extra = `Adicional` + `ServicoAdicional`. Os dois = `Servico` e `Adicional` com o mesmo nome.
- No agendamento, depois da escolha do serviço, oferecer os extras ligados mostrando preço somado, tempo somado e tempo total. Conferir se a tela atual já faz isso.

## Fica para o construtor

- Texto da página em português simples, sem termo técnico ("extra" em vez de "adicional/upsell" na fala com ela).
- Depois da resposta: atualizar o CSV com as colunas "Tipo" e "Oferecido em".
