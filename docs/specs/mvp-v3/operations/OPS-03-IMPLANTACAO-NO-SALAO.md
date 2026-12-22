---
lifecycle: reference
---

> **Referência de contrato/aceite:** consulte a seção v3 e as decisões datadas mais recentes. Estar nesta pasta não significa implementação integral ou aceite. Trabalho pendente é definido exclusivamente pela [fila vigente](../../../execution/WORK-QUEUE.json).

# OPS-03 — Ambiente, dados e implantação assistida no primeiro salão

Base ee09ad4. Fonte DEC-001/002, IMP-12 e pedido atual de finalizar MVP para uso comercial. Status: preparação de runbook/ensaio local READY; produção WAIT_ENVIRONMENT. Escolha de provedor, domínio, orçamento, banco e janela não foi fornecida. Não comprar, migrar hosting, tocar banco real ou disparar mensagens como efeito de planejar.

## Contratos de implantação

- Uma ficha de ambiente por destino: owner, hostname/URL, aplicação/commit, DB/cluster/schema/versão, região, origem de APP_URL, segredos gerenciados, TLS, backup/restore, supervisão do worker e responsabilidades. Nunca incluir valores de segredo/URLs com senha na ficha. Credenciais ficam no mecanismo do ambiente; não em Git ou traces.
- Banco inicial do salão: identificar se vazio ou legado; inventariar formato/volume de catálogo, profissionais/vínculos, regras, clientes/opt-out, reservas futuras e saldos/obrigações. Importação é dry-run com validação, duplicidades/erros e reconciliação assinada pela gestora antes de escrita real. Telefone não é identidade única para fundir pessoas.
- Não inventar saldos iniciais, horários, fuso ou formas de pagamentos antigos. Saldo transportado/ajustes exigem regra e registro compensatório aprovado; nenhum UPDATE/DELETE no ledger para acertar número. D-01 define fuso/legado; D-02 caixa quando expandido.

## Fatias e paths

**ENV-A** cria somente `docs/specs/mvp-v3/operations/PILOT-ENVIRONMENT.md` com campos pendentes e comandos parametrizados; runtime/deploy config apenas após destino conhecido. Mapear versão Node/Bun, migrate deploy, HTTPS/cookie secure, readiness privado e gateway desabilitado. Manter reverseproxy já existente se atender ambiente escolhido; não migrar plataforma por preferência do agente.

**DB-A** dono único `prisma/schema.prisma`, `prisma/migrations/**` e scripts de import/restore estritamente escopados. Aplicar migrations aditivas em banco descartável e staging identificado, verificar compatibilidade da aplicação anterior e constraints. Nunca executar bootstrap.sql legado nem reset/prune para resolver incompatibilidade. Cada plano de schema CORE/ARC entra em fila desse dono e declara ordem/compatibilidade.

**BKP-A** ensaio local de backup→restore em **outro destino descartável** criado para o runId, com identidade/URL guardadas antes de qualquer escrita; origem nunca é restore target. Comparar contagens escopadas e invariantes de dinheiro/recibos/eventos/chaves, medir tempo de recuperação e registrar somente resumo sanitizado. Retenção/criptografia/acesso e RPO/RTO do ambiente real são definidos com owner; teste local não prova backup gerenciado de produção.

**REL-A** ensaio de release em staging privado com build identificado, gates API/PG/browser e ensaio de rollback não destrutivo. Rodar agendar→atender→fechar→repassar→caixa→CRM com gestora/profissional/público. Integridade de todo o ledger reconciliada, links/grants/tenant/roles validados, sessões antigas inativadas negadas. Sem sandbox de PSP/pagamento online inventado: Fechou registra operações do salão; recebimento do SaaS é processo comercial separado.

**PIL-A** implantação assistida em janela acordada: dados conferidos, usuários reais criados/convites aceitos, treinamento por tarefa, suporte/contato de incidente, checklist de abertura e fechamento do dia. Não abandonar controle anterior sem comparar resultados e definir procedimento de contingência. Mensagens reais só depois de selecionar/testar canal e configurar autorização/destino/consentimentos aplicáveis. Modo manual versus automação é escolha explícita do piloto, sem cortar o pilar DEC-025 silenciosamente.

## DB-A — Importação do cadastro com conferência

Antes da conferência, configure o horário semanal do salão e copie os três modelos de `docs/quality/mapa-pre-vps/` da branch `florianothyago/mapa-pre-vps`. Substitua as linhas de exemplo pelos dados aprovados. Salve os arquivos em UTF-8, separados por ponto e vírgula, e use `|` para separar vários nomes na mesma célula.

Na raiz do projeto, com `DATABASE_URL` já apontando para o destino autorizado e as dependências disponíveis:

```sh
bun --no-env-file scripts/importar-cadastro.ts \
  --salao-id "$SALAO_ID" --gestora-id "$GESTORA_ID" \
  --reguas reguas.csv --servicos servicos.csv --profissionais profissionais.csv
```

- Confira o host, o banco, o esquema e o salão impressos. O esquema vem de `schema` em `DATABASE_URL` e assume `public` quando omitido. A conta indicada precisa ser de uma gestora desse salão. A simulação lista os serviços, valores, duração, régua e equipe da planilha, além dos erros por linha. Guarde o relatório conferido pela gestora antes de aplicar.
- Para gravar, acrescente `--aplicar` e digite o destino exato exibido no formato `host:porta/banco/esquema/id-do-salão`. Qualquer erro bloqueia o lote inteiro. Se o cadastro mudar enquanto o comando aguarda confirmação, rode a conferência novamente.
- Serviços e profissionais referenciados pelas duas planilhas devem estar no lote. Indicar o vínculo em qualquer uma delas é suficiente. Cada profissional precisa de pelo menos um serviço ativo. As réguas podem vir do lote ou já estar no salão. Para reutilizar uma régua existente, ela precisa pertencer ao salão e ser compartilhada ou exclusiva do próprio serviço. Adicionais precisam estar cadastrados e ativos, pois o modelo só informa o nome deles.
- Informe os sete dias da escala com intervalo `HH:MM-HH:MM` ou `folga`. Informe preço e aluguel em reais, régua em pontos percentuais (por exemplo, `50,25`) e duração em minutos ou horas (por exemplo, `45 min` ou `1h30`).
- A importação reutiliza registros compatíveis pelo nome normalizado dentro do salão e acrescenta vínculos ausentes. Divergências de cadastro são encaminhadas para conferência. E-mail de acesso e observações da planilha ficam fora da gravação. A lista de fotos serve para conferência. Envie convites e fotos pela tela.

[Exemplo de relatório da conferência](../../../quality/IMPORTACAO-CADASTRO-DRY-RUN.md).

## Expurgo de fotos de serviço

No modo `disco` ([DEC-033](../../../adr/DEC-033-Fotos-no-Disco-da-VPS.md)), use `FECHOU_STORAGE_MODE=disco` e `FECHOU_FOTOS_DIR`, com o mesmo volume em `app` e `ops`. As áreas `publicas` e `lixeira` substituem os dois buckets, e o agendamento, a retenção e a retomada abaixo valem igualmente. O restante desta seção sobre buckets e credenciais se aplica ao modo `supabase`.

No modo `supabase`, antes de habilitar fotos na implantação, confirmar que o projeto Supabase do ambiente tem os dois buckets exigidos: `servicos` público para as fotos publicadas e `servicos-lixeira` privado para as fotos removidas. A lixeira privada deve existir durante toda a operação de fotos.

Na implantação, agendar diariamente na VPS a execução de `bun run scripts/expurgar-fotos-removidas.ts` na raiz da versão em operação. Usar as variáveis `DATABASE_URL`, `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` do mesmo ambiente. O script reconcilia as movimentações pendentes dentro do prazo de retenção com a lixeira privada. Após 30 dias, apaga eventuais cópias nos dois buckets e exclui o registro. O expurgo marca a foto vencida no banco antes de remover os objetos fora da transação. Se algum bucket falhar ou o processo parar, a próxima execução retoma pelo mesmo caminho. O registro só é apagado depois de ambos os buckets responderem com sucesso. A saída informa as contagens de exclusões e falhas. Monitorar saídas com código diferente de zero.

### Tarefas recorrentes e encerramento

- `FECHOU_OPERATION_TIMEOUT_MS` limita o tempo total dos comandos pontuais (padrão 300000 ms). Um erro em qualquer salão ou um timeout gera código de saída 1. O resumo usa contagens sem dados de clientes. Reexecute após investigar a falha.
- Para recuperar uma competência de despesas, use `bun run scripts/processar-despesas-recorrentes.ts --mes=AAAA-MM`. Repetir a mesma competência preserva o lançamento existente. Agende aniversários em horários que cubram o período após as 9h nos fusos dos salões. O resumo contabiliza descartes por motivo.
- `bun run scripts/communication-worker.ts --check` verifica a conexão e reporta o estado e as contagens da fila. Espera pela integração desabilitada é um estado válido quando a entrega externa está desligada. Fila parada, resultado incerto ou falha de diagnóstico devolvem código 1. Em `--once`, falha no lote ou salão também devolve 1. O worker contínuo termina o lote atual antes de sair após `SIGTERM` ou `SIGINT`.
- O app fecha os fluxos SSE ao receber sinal de parada e tenta desconectar o Prisma com prazo. Dimensione o `connection_limit` na `DATABASE_URL` considerando app, worker e tarefas simultâneas. Reserve tempo de parada no supervisor para a drenagem e confira o tempo real com fluxos ativos no staging antes de liberar o deploy.


## Aceites

AC-OPS3.1: destino autorizado e identidade conferida antes de migration/import/restore/deploy. AC-OPS3.2: restore em destino separado recupera dados/invariantes, plano de retorno executado sem apagar origem. AC-OPS3.3: gestora e profissional executam jornada real em staging e depois piloto, erros/assistência documentados, sem PII no relatório. AC-OPS3.4: release tem SHA, evidências, limites, responsáveis e suporte; nenhuma pendência crítica de segurança/financeiro/tenant/backup ocultada como entregue.

Piloto aceito, receita recebida e arquitetura finalizada são estados diferentes. Se ambiente/dados/decisão humana não forem fornecidos, entregar configuração parametrizada e dry-run local; não declarar implantação concluída. Para rollback pausar worker, preservar dados/eventos e voltar aplicação compatível; perda de dados não é rollback.

> Execute somente ENV-A/DB-A/BKP-A/REL-A/PIL-A atribuído, com destino explícito e gates satisfeitos. Preparação local é permitida; execução real exige autorização e identidade do destino já presentes. Se faltarem, detalhe campos/ações concretos pendentes e siga no trabalho independente. Não peça autorização genérica para ações já autorizadas e não invente conta/provedor/salão.
