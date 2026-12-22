import { createHash } from 'node:crypto'
import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import {
  assertReceiptRoundTrip,
  decodeReceipt,
  type DomainEventDraft,
  type DurableCommand,
  type IDurableOperation,
  type JsonObject,
  type JsonValue,
  type OperationCallbacks,
  type OperationIdentity,
  type ReceiptCodec,
} from '@/shared/application/ports/IDurableOperation'
import type { IUnitOfWork } from '@/shared/application/ports/IUnitOfWork'
import { ConflictError, ForbiddenError, ValidationError } from '@/shared/errors/domain-errors'
import { withSerializableTx } from '@/shared/serializable-retry/with-serializable-tx'

const common = z.object({ salonId: z.string().min(1), agendamentoId: z.string().min(1) }).passthrough()
const schemas = {
  'repasse.registrado':z.object({salonId:z.string().min(1),repasseId:z.string().min(1),profissionalId:z.string().min(1),valor:z.number(),forma:z.literal('pix')}),
  'despesa.lancada':z.object({salonId:z.string().min(1),despesaId:z.string().min(1),competencia:z.string(),valorCentavos:z.number().int()}),
  'caixa.fechado':z.object({salonId:z.string().min(1),fechamentoCaixaId:z.string().min(1),data:z.string(),temDiferenca:z.boolean()}),
  'lista-espera.vaga':z.object({salonId:z.string().min(1),listaEsperaId:z.string().min(1),clienteId:z.string().min(1),profissionalId:z.string().min(1),inicio:z.string().min(16),ofertaToken:z.string().optional(),reservadoAte:z.string().optional(),link:z.string().optional()}),
  'mensagem.status': z.object({ salonId: z.string().min(1), mensagemId: z.string().min(1), status: z.enum(['FALHOU', 'ENVIADO', 'ENTREGUE']) }),
  'notificacao.lida': z.object({ salonId: z.string().min(1), notificacaoId: z.string().min(1), destinatarioUsuarioId: z.string().min(1) }),
  'notificacao.nova': z.object({ salonId: z.string().min(1), notificacaoId: z.string().min(1), destinatarioUsuarioId: z.string().min(1) }),
  'agendamento.confirmado':common.extend({profissionalId:z.string().min(1)}),
  'agendamento.criado': common.extend({
    clienteId: z.string().min(1),
    profissionalId: z.string().min(1),
    servicoId: z.string().min(1),
    dataHoraIso: z.iso.datetime(),
    valorEstimado: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  }),
  'agendamento.alterado': common.extend({
    motivo: z.enum(['reagendado', 'cancelado']),
    novaDataHoraIso: z.iso.datetime().optional(),
  }),
  'agendamento.lembrete': common.extend({ dataHoraIso: z.iso.datetime() }),
  'atendimento.chegada': common.extend({ profissionalId: z.string().min(1) }),
  'atendimento.iniciado': common.extend({ profissionalId: z.string().min(1) }),
  'agendamento.nao-compareceu': common.extend({ profissionalId:z.string().min(1), acao:z.enum(['marcado','desfeito']), statusAnterior:z.string().min(1), usuarioId:z.string().min(1) }),
  'atendimento.concluido': common.extend({
    valorTotal: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    valorGorjeta: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  }),
}

export type OperationActor = Readonly<{ salonId: string; actorId: string }>
export type EventDraft = {
  eventType: DomainEventDraft['eventType']
  schemaVersion: 1
  salonId: string
  aggregateType: 'Ledger' | 'Despesa' | 'FechamentoCaixa' | 'Agendamento' | 'NotificacaoEquipe' | 'MensagemDisparo' | 'ListaEspera'
  aggregateId: string
  occurredAt: Date
  payload: Prisma.InputJsonObject
}

/** JSON canonicalization is also a runtime guard: no Date, undefined, bigint or NaN in durable contracts. */
export function canonicalJSON(value: unknown): string {
  const active = new Set<object>()

  const serialize = (current: unknown): string => {
    if (current === null || typeof current === 'string' || typeof current === 'boolean') return JSON.stringify(current)
    if (typeof current === 'number' && Number.isFinite(current)) return JSON.stringify(current)
    if (typeof current !== 'object') throw new ValidationError('Contrato deve conter somente JSON finito')
    if (active.has(current)) throw new ValidationError('Contrato deve conter somente JSON finito')
    active.add(current)

    if (Array.isArray(current)) {
      if (Reflect.getPrototypeOf(current) !== Array.prototype) {
        throw new ValidationError('Contrato deve conter somente JSON finito')
      }
      const keys = Reflect.ownKeys(current)
      const length = current.length
      if (keys.length !== length + 1 || !keys.includes('length')) {
        throw new ValidationError('Contrato deve conter somente JSON finito')
      }
      const parts: string[] = []
      for (let index = 0; index < length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(current, String(index))
        if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) {
          throw new ValidationError('Contrato deve conter somente JSON finito')
        }
        parts.push(serialize(descriptor.value))
      }
      active.delete(current)
      return `[${parts.join(',')}]`
    }

    const prototype = Reflect.getPrototypeOf(current)
    if (prototype !== Object.prototype && prototype !== null) {
      throw new ValidationError('Contrato deve conter somente JSON finito')
    }
    const keys = Reflect.ownKeys(current)
    for (const key of keys) {
      if (typeof key !== 'string') throw new ValidationError('Contrato deve conter somente JSON finito')
      const descriptor = Object.getOwnPropertyDescriptor(current, key)
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) {
        throw new ValidationError('Contrato deve conter somente JSON finito')
      }
    }
    const sorted = (keys as string[]).sort()
    const result = `{${sorted.map(key => `${JSON.stringify(key)}:${serialize((current as Record<string, unknown>)[key])}`).join(',')}}`
    active.delete(current)
    return result
  }

  return serialize(value)
}

export function validateEvent(actor: OperationActor, event: EventDraft | DomainEventDraft): void {
  if (!actor.salonId || !actor.actorId) throw new ForbiddenError('Contexto de operação ausente')
  if (
    event.salonId !== actor.salonId ||
    (event.payload as Record<string, unknown>).salonId !== actor.salonId ||
    (event.payload as Record<string, unknown>)[event.eventType==='repasse.registrado'?'repasseId':event.eventType==='despesa.lancada'?'despesaId':event.eventType==='caixa.fechado'?'fechamentoCaixaId':event.eventType==='lista-espera.vaga'?'listaEsperaId':event.eventType.startsWith('notificacao.') ? 'notificacaoId' : event.eventType === 'mensagem.status' ? 'mensagemId' : 'agendamentoId'] !== event.aggregateId
  ) {
    throw new ForbiddenError('Evento fora do contexto da operação')
  }
  if (
    event.schemaVersion !== 1 ||
    event.aggregateType !== (event.eventType==='repasse.registrado'?'Ledger':event.eventType==='despesa.lancada'?'Despesa':event.eventType==='caixa.fechado'?'FechamentoCaixa':event.eventType==='lista-espera.vaga'?'ListaEspera':event.eventType.startsWith('notificacao.') ? 'NotificacaoEquipe' : event.eventType === 'mensagem.status' ? 'MensagemDisparo' : 'Agendamento') ||
    !event.aggregateId ||
    !(event.occurredAt instanceof Date) ||
    !Number.isFinite(event.occurredAt.getTime()) ||
    !schemas[event.eventType]?.safeParse(event.payload).success
  ) {
    throw new ValidationError('Evento de domínio inválido')
  }
  canonicalJSON(event.payload)
}

/** Never opens its own transaction; persistence failures propagate to the caller. */
export async function appendEvents(
  tx: Prisma.TransactionClient,
  actor: OperationActor,
  scope: string,
  operationId: string,
  events: readonly (EventDraft | DomainEventDraft)[],
) {
  for (const [eventIndex, event] of events.entries()) {
    validateEvent(actor, event)
    const eventId = createHash('sha256').update(canonicalJSON([actor.salonId, scope, operationId, eventIndex])).digest('hex')
    await tx.domainEventOutbox.create({
      data: {
        ...event,
        payload: event.payload as Prisma.InputJsonObject,
        eventId,
        operationScope: scope,
        operationId,
        eventIndex,
      },
    })
  }
}

function assertValidOperationIdentity(identity: OperationIdentity): void {
  const { salonId, actorId, operationScope, operationId } = identity
  if (
    ![salonId, actorId, operationScope, operationId].every(
      value => typeof value === 'string' && value.trim().length > 0 && value.length <= 300,
    )
  ) {
    throw new ValidationError('Identidade de operação inválida')
  }
}

function encodeValidatedReceipt<R>(codec: ReceiptCodec<R>, result: R): JsonValue {
  try {
    return assertReceiptRoundTrip(codec, result)
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ValidationError(
        error.message.includes('non-null')
          ? 'Resultado deve ser um valor JSON não nulo'
          : 'Contrato deve conter somente JSON finito',
      )
    }
    throw error
  }
}

function decodeValidatedReceipt<R>(codec: ReceiptCodec<R>, stored: unknown): R {
  try {
    return decodeReceipt(codec, stored)
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ValidationError('Recibo persistido inválido')
    }
    throw error
  }
}

export class PrismaOperationRunner<Tx> implements IDurableOperation<Tx>, IUnitOfWork<Tx> {
  constructor(
    private readonly client: PrismaClient,
    private readonly createTxPort: (tx: Prisma.TransactionClient) => Tx,
  ) {}

  async execute<R>(
    command: DurableCommand,
    codec: ReceiptCodec<R>,
    callbacks: OperationCallbacks<Tx, R>,
  ): Promise<R> {
    assertValidOperationIdentity(command)
    const requestFingerprint = createHash('sha256').update(canonicalJSON(command.input)).digest('hex')
    const key = {
      salonId: command.salonId,
      operationScope: command.operationScope,
      operationId: command.operationId,
    }

    // Unique-key races require rollback and a new transaction, never queries on an aborted tx.
    for (let raceAttempt = 0; ; raceAttempt++) {
      let outcome: { result: R; created: boolean }
      try {
        outcome = await withSerializableTx(
          this.client,
          async prismaTx => {
            const txPort = this.createTxPort(prismaTx)
            // Mandatory on replay too: authorization happens before receipt lookup or decode.
            await callbacks.authorize(txPort)
            const previous = await prismaTx.idempotentOperation.findUnique({
              where: { salonId_operationScope_operationId: key },
            })
            if (previous) {
              if (previous.actorId !== command.actorId) throw new ForbiddenError('Recibo pertence a outro ator')
              if (previous.requestFingerprint !== requestFingerprint) {
                throw new ConflictError('Chave reutilizada com outro comando')
              }
              if (previous.result === null) throw new ConflictError('Resultado de operação incompleto')
              return { result: decodeValidatedReceipt(codec, previous.result), created: false }
            }

            await prismaTx.idempotentOperation.create({
              data: { ...key, actorId: command.actorId, requestFingerprint },
            })
            const outcome = await callbacks.mutate(txPort)
            const encodedResult = encodeValidatedReceipt(codec, outcome.result)
            await appendEvents(prismaTx, command, command.operationScope, command.operationId, outcome.events)
            await prismaTx.idempotentOperation.update({
              where: { salonId_operationScope_operationId: key },
              data: { result: encodedResult as Prisma.InputJsonValue },
            })
            return {
              result: decodeValidatedReceipt(codec, JSON.parse(canonicalJSON(encodedResult)) as JsonValue),
              created: true,
            }
          },
          { maxAttempts: 8 },
        )
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error
        if (error.meta?.modelName !== 'IdempotentOperation' || raceAttempt >= 2) {
          throw new ConflictError('Registro único já existe')
        }
        continue
      }
      if (outcome.created) callbacks.onCommitted?.()
      return outcome.result
    }
  }

  async run<R>(work: (tx: Tx) => Promise<R>): Promise<R> {
    return withSerializableTx(
      this.client,
      async prismaTx => work(this.createTxPort(prismaTx)),
      { maxAttempts: 8 },
    )
  }
}

export const jsonIdentityCodec: ReceiptCodec<Prisma.JsonValue> = {
  encode: value => {
    canonicalJSON(value)
    if (value === null) throw new ValidationError('Resultado deve ser um valor JSON não nulo')
    return value as JsonValue
  },
  decode: stored => stored as Prisma.JsonValue,
}

export async function executeLegacyOperation(
  client: PrismaClient,
  command: OperationIdentity & { input: Prisma.InputJsonValue },
  authorize: (tx: Prisma.TransactionClient) => Promise<void>,
  mutate: (tx: Prisma.TransactionClient) => Promise<{ result: Prisma.InputJsonValue; events: readonly EventDraft[] }>,
): Promise<Prisma.JsonValue> {
  const runner = new PrismaOperationRunner(client, tx => tx)
  return runner.execute(
    {
      salonId: command.salonId,
      actorId: command.actorId,
      operationScope: command.operationScope,
      operationId: command.operationId,
      input: command.input as unknown as JsonObject,
    },
    jsonIdentityCodec,
    {
      authorize,
      mutate: async tx => {
        const outcome = await mutate(tx)
        return {
          result: outcome.result as Prisma.JsonValue,
          events: outcome.events as unknown as readonly DomainEventDraft[],
        }
      },
    },
  )
}
