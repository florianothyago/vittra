---
lifecycle: reference
---

> Consulte a [fila vigente](../../../execution/WORK-QUEUE.json) para o estado das tarefas. A configuração abaixo precisa ser homologada no servidor pelo responsável antes de receber dados do salão.

# ENV-A · Fechou no Coolify

Preencha uma ficha por destino no canal privado de operação. Registre os valores públicos e as referências aos segredos. Senhas, chaves e URLs com credenciais ficam nas variáveis protegidas do recurso correspondente.

| Campo | Staging privado (`REL-A`) | Produção piloto (`PIL-A`) |
| --- | --- | --- |
| Responsável, janela e dados | Thyago ou operador autorizado, dados sintéticos | Thyago, janela aprovada e salão confirmado |
| Recurso, domínio e origem | Recurso Coolify próprio, domínio HTTPS protegido, `APP_URL` de staging | Outro recurso Coolify e domínio HTTPS do piloto |
| Versão | Commit e imagens do ensaio | Commit, imagens do release e imagens anteriores preservadas |
| PostgreSQL 16 na VPS | Serviço `postgres`, base `fechou_staging`, schema `public`, rede e volume próprios | Outro serviço `postgres`, base `fechou_producao`, schema `public`, rede e volume próprios |
| Fotos ([DEC-033](../../../adr/DEC-033-Fotos-no-Disco-da-VPS.md)) | Volume `fotos` do recurso de staging ou `disabled` | Volume `fotos` do recurso do piloto, incluído no backup |
| Comunicação | Webhook externo desativado. Habilitar loop e agendas após ensaio | Webhook externo desativado no piloto manual via `wa.me` |
| Backup e recuperação | Dump pré-migração e ensaio isolado | Diário e pré-migração; preencher destino externo, retenção e responsáveis |

## Conferir no Mac e por SSH

No Mac, use `ssh USUARIO@HOST_DA_VPS`. No SSH, confira recursos, portas, proxy e redes antes de criar o recurso:

```bash
nproc
free -h
swapon --show
findmnt -T /tmp
df -hT / /data "$(docker info --format '{{.DockerRootDir}}')"
docker system df
sudo ss -lntup
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}\t{{.Networks}}'
docker network ls
docker stats --no-stream
```

Confirme a restrição de acesso administrativo ao Coolify antes de abrir o staging. Faça um build por vez. Na VPS compartilhada, use disco persistente para arquivos de trabalho e backups, pois `/tmp` fica em RAM. Os tetos iniciais em execução são 1 CPU e 1 GiB para cada um de `app` e `postgres`, 0,5 CPU e 384 MiB para `ops` e 0,5 CPU e 512 MiB para `migrate`. Observe memória disponível, swap e o tempo de resposta do OpenBot antes de manter os dois ambientes juntos. Use um builder separado ou imagens prontas se a folga for insuficiente.

## Configurar o Coolify

1. Crie uma aplicação Docker Compose por ambiente, selecione `/compose.coolify.yaml` na revisão aprovada e use **Raw (deploy file as-is)**. No modo gerenciado, versões do Coolify acrescentam a rede do proxy aos demais serviços. No modo Raw, as labels do arquivo publicam só `app:3000`. Confira que só o Traefik e o `app` entram na rede do recurso `COOLIFY_RESOURCE_UUID`. `postgres` e `migrate` ficam apenas na rede interna do banco, e `ops` tem rede própria de saída para integrações. Se a versão instalada não conectar a rede do recurso ao Traefik, ajuste o proxy antes de expor o app.
2. Defina `FECHOU_DOMAIN` como hostname e `APP_URL` como a mesma origem com `https://`. Confira os pontos de entrada `http` e `https` do Traefik e `FECHOU_TLS_CERT_RESOLVER` (padrão `letsencrypt`). Antes de abrir o staging, configure uma restrição de acesso, por exemplo uma lista de IPs autorizados na configuração do Traefik. Passe sua referência em `FECHOU_HTTPS_MIDDLEWARES`, como `fechou-staging-acesso@file`. Mantenha a mesma proteção em routers adicionais de rate limit. Desligue o deploy automático do piloto.
3. Use [.env.coolify.example](../../../../.env.coolify.example) como lista de variáveis. Defina `POSTGRES_USER`, `POSTGRES_DB` e `POSTGRES_PASSWORD` próprios por ambiente. `DATABASE_URL` e `DIRECT_URL` usam `postgres:5432` e a base da ficha. Codifique caracteres reservados da senha nas URLs. Use `JWT_SECRET` distinto por ambiente com pelo menos 32 bytes aleatórios. O Dockerfile usa Node 22 no web e Bun 1.3.10 no `ops`.
4. Mantenha `FECHOU_WEBHOOK_DELIVERY_ENABLED=false` e `FECHOU_COMMUNICATION_WORKER_ENABLED=false` de início. Declare `FECHOU_SINGLE_PROCESS_RATE_LIMIT` conforme a topologia aprovada de uma réplica; preencha `FECHOU_RATE_LIMIT_SECRET` se usado e `RESEND_WEBHOOK_SECRET` se houver webhook de e-mail. Para fotos, use `FECHOU_STORAGE_MODE=disco`; o Compose já define a pasta e o volume. O modo `supabase` exige `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`. Use `disabled` só após integrar e conferir THY-57. Na revisão anterior à THY-57, a ausência das credenciais de fotos devolve `503` em modo produção também no staging. Um `200` com credenciais presentes não verifica permissões dos buckets. Faça upload, leitura, remoção e restauração com dados sintéticos.
5. Os argumentos de build do PostHog são `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST` e `POSTHOG_PROJECT_ID`. Deixe-os vazios se a integração estiver desligada. Na THY-12, a chave pessoal `POSTHOG_API_KEY` entra como segredo BuildKit no ID `posthog_api_key`, nunca como argumento ou variável do runtime. Exemplo no builder autorizado, com as variáveis já exportadas pelo cofre:

   ```bash
   docker build --target runtime \
     --build-arg NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN \
     --build-arg NEXT_PUBLIC_POSTHOG_HOST \
     --build-arg POSTHOG_PROJECT_ID \
     --secret id=posthog_api_key,env=POSTHOG_API_KEY \
     -t "$FECHOU_APP_IMAGE" .
   ```

   O Compose padrão omite o segredo. Para construir no Coolify em modo Raw, mapeie `build.secrets` do `app` para esse ID numa configuração aprovada. Se a versão instalada não suportar a montagem com segurança, use a imagem do builder autorizado. Prove o upload com um erro de teste que mostre arquivo e linha no PostHog.

## Conferir migração e operação

Antes de migrar uma base existente, valide a identidade do destino e faça o backup da próxima seção. `migrate` roda uma vez com `prisma migrate deploy` após `pg_isready`. `app` e `ops` dependem da saída com código zero. Confira a primeira subida e uma atualização no staging. Use somente migrações versionadas.

No SSH, consulte o healthcheck do container do app identificado em `APP_CONTAINER`. Pelo Mac na rede autorizada, consulte a rota HTTPS e os cabeçalhos:

```bash
docker inspect --format '{{.State.Health.Status}}' "$APP_CONTAINER"
test "$(curl -sS -o /dev/null -w '%{http_code}' "$APP_URL/api/health")" = 200
curl -fsS "$APP_URL/api/health"
curl -fsSI "$APP_URL/login"
```

No Terminal do `ops` do mesmo recurso, rode `bun run scripts/communication-worker.ts --check`. Confira `status: ready`, idade da fila e ocorrências incertas antes de liberar o loop com `FECHOU_COMMUNICATION_WORKER_ENABLED=true`. Ensaie `--once` com dados sintéticos ou em janela aprovada, pois ele consome eventos.

No Coolify, cadastre as três tarefas abaixo no serviço `ops`, com horários distintos, fuso conferido e timeout inferior ao intervalo. Confira a saída e o efeito no banco. Deixe o expurgo desativado enquanto as fotos estiverem desligadas:

```bash
bun run scripts/processar-despesas-recorrentes.ts
bun run scripts/processar-aniversarios.ts
bun run scripts/expurgar-fotos-removidas.ts
```

## BKP-A · Backup e restore em destino separado

Agende um dump diário e um antes de cada migração. Registre retenção, alerta em caso de falha, RPO (perda de dados tolerada) e RTO (prazo para retomar a operação). Um dump diário pode deixar quase 24 horas de gravações fora da cópia. Se esse intervalo for excessivo, defina recuperação até um ponto no tempo. O dump não contém as fotos: copie também o volume `fotos`, depois do dump.

No SSH, abra Bash. Defina `PG_CONTAINER` e `EXPECTED_DB` conforme a ficha e `BACKUP_DIR` como diretório restrito em disco persistente, por exemplo `/data/fechou/backups/staging`, provisionado pelo operador. `set -e` encerra o bloco à primeira falha:

```bash
(
  set -euo pipefail
  umask 077
  : "${BACKUP_DIR:?Informe o diretorio em disco}"
  : "${PG_CONTAINER:?Informe o container de origem}"
  : "${EXPECTED_DB:?Informe a base esperada}"
  test -d "$BACKUP_DIR"
  case "$(realpath "$BACKUP_DIR")/" in /tmp/*|/dev/shm/*) exit 1 ;; esac
  case "$(findmnt -n -o FSTYPE -T "$BACKUP_DIR")" in ''|tmpfs|ramfs) exit 1 ;; esac
  df -hT "$BACKUP_DIR"

  docker exec "$PG_CONTAINER" sh -ec '
    test "$POSTGRES_DB" = "$1"
    psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
      -c "SELECT current_database(), current_schema(), current_user, version();"
  ' sh "$EXPECTED_DB"

  dump=$(mktemp "$BACKUP_DIR/fechou-$EXPECTED_DB-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX.partial")
  docker exec "$PG_CONTAINER" sh -ec '
    test "$POSTGRES_DB" = "$1"
    pg_dump -Fc --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"
  ' sh "$EXPECTED_DB" > "$dump"
  test -s "$dump"
  docker exec -i "$PG_CONTAINER" pg_restore --list < "$dump" > /dev/null
  mv -- "$dump" "${dump%.partial}.dump"
  dump="${dump%.partial}.dump"
  (cd "$BACKUP_DIR" && sha256sum "${dump##*/}" > "${dump##*/}.sha256")
  printf 'Dump conferido: %s\n' "$dump"
)
```

Envie o dump e seu checksum por canal autenticado para armazenamento cifrado fora da VPS. No ensaio, recupere essa cópia para disco persistente. Provisione um PostgreSQL 16 descartável com rede e volume próprios, sem o app do piloto conectado, e uma base vazia `fechou_restore_<run_id>`. Informe `RESTORE_CONTAINER`, `RESTORE_DB` e `RESTORE_DUMP`. O bloco compara os IDs e os volumes para impedir restauração no destino errado:

```bash
(
  set -euo pipefail
  : "${PG_CONTAINER:?Informe o container de origem}"
  : "${RESTORE_CONTAINER:?Informe o container descartavel}"
  : "${RESTORE_DB:?Informe a base descartavel}"
  : "${RESTORE_DUMP:?Informe o dump recuperado}"
  case "$RESTORE_DB" in fechou_restore_?*) ;; *) exit 1 ;; esac
  test -s "$RESTORE_DUMP"
  case "$(realpath "$RESTORE_DUMP")" in /tmp/*|/dev/shm/*) exit 1 ;; esac
  case "$(findmnt -n -o FSTYPE -T "$RESTORE_DUMP")" in ''|tmpfs|ramfs) exit 1 ;; esac
  (cd "$(dirname "$RESTORE_DUMP")" && sha256sum -c "${RESTORE_DUMP##*/}.sha256")

  source_id=$(docker inspect --format '{{.Id}}' "$PG_CONTAINER")
  target_id=$(docker inspect --format '{{.Id}}' "$RESTORE_CONTAINER")
  test "$source_id" != "$target_id"
  pgdata_mount='{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Source}}{{end}}{{end}}'
  source_data=$(docker inspect --format "$pgdata_mount" "$source_id")
  target_data=$(docker inspect --format "$pgdata_mount" "$target_id")
  test -n "$source_data" && test -n "$target_data" && test "$source_data" != "$target_data" || exit 1

  time docker exec -i "$target_id" sh -ec '
    test "$POSTGRES_DB" = "$1"
    actual_db=$(psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
      -c "SELECT current_database();")
    test "$actual_db" = "$1"
    tables=$(psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
      -c "SELECT count(*) FROM pg_tables WHERE schemaname = current_schema();")
    test "$tables" = 0
    pg_restore --single-transaction --exit-on-error --no-owner --no-acl \
      -U "$POSTGRES_USER" -d "$POSTGRES_DB"
  ' sh "$RESTORE_DB" < "$RESTORE_DUMP"
)
```

No ensaio com dados sintéticos, compare com a origem estável: contagens de agendamentos, pagamentos, recibos (`idempotent_operations`), eventos (`domain_event_outbox`), somas em centavos de pagamentos e ledger e saldos por salão. Confirme que a origem está intacta. Aponte uma aplicação de teste apenas para a base restaurada, sem webhooks e com tarefas pausadas. Meça o tempo até o app voltar a operar e registre só resultados agregados. Veja as comparações no [ensaio local existente](../../../../scripts/pilot-restore-rehearsal.mjs).

## Rollback de imagem sem perder gravações

Antes da atualização, pause as agendas e o loop do `ops`, preserve o Compose e as configurações do release anterior e guarde as imagens de `app` e `ops` com referências imutáveis ou tags protegidas. Prove em staging que a versão anterior funciona sobre o schema novo.

Se for preciso voltar, mantenha os jobs pausados e a entrega externa desativada. Volte as duas imagens no **mesmo recurso, projeto Compose, banco e volume**. Em manutenção aprovada por SSH, use os valores reais de `COMPOSE_PROJECT`, `COMPOSE_FILE_EFFECTIVE` e `COMPOSE_ENV_FILE` do recurso. Crie em disco o override `ROLLBACK_FILE` abaixo e informe `ROLLBACK_APP_IMAGE` e `ROLLBACK_OPS_IMAGE` com as referências anteriores já disponíveis no host.

```yaml
services:
  app:
    image: "${ROLLBACK_APP_IMAGE:?Informe a imagem web validada}"
    environment:
      FECHOU_WEBHOOK_DELIVERY_ENABLED: "false"
  ops:
    image: "${ROLLBACK_OPS_IMAGE:?Informe a imagem ops validada}"
    environment:
      FECHOU_WEBHOOK_DELIVERY_ENABLED: "false"
      FECHOU_COMMUNICATION_WORKER_ENABLED: "false"
```

Exporte as duas referências na sessão SSH. Valide e aplique o override:

```bash
docker compose -p "$COMPOSE_PROJECT" --env-file "$COMPOSE_ENV_FILE" \
  -f "$COMPOSE_FILE_EFFECTIVE" -f "$ROLLBACK_FILE" config --quiet

docker compose -p "$COMPOSE_PROJECT" --env-file "$COMPOSE_ENV_FILE" \
  -f "$COMPOSE_FILE_EFFECTIVE" -f "$ROLLBACK_FILE" \
  up -d --no-build --no-deps --pull never app ops
```

Confira `/api/health`, login, uma jornada de escrita, fila e financeiro. Registre a revisão no Coolify antes de religar os jobs ou liberar novos deploys. Se o schema for incompatível, pause escritas, preserve a base atual e corrija para frente ou restaure em outra base para reconciliar as gravações posteriores. Restaurar o dump sobre a origem perderia essas gravações.

## Importação e aceite do salão

Confira inventário, vínculos, saldos e agendamentos futuros na simulação de importação. Transporte saldos por lançamento rastreável aprovado pela gestora. Preserve recibos, eventos e lançamentos existentes. Libere o piloto depois de provar as jornadas autenticadas no staging, conciliar agenda, caixa e repasses e registrar a aprovação. Veja [OPS-03](OPS-03-IMPLANTACAO-NO-SALAO.md).
