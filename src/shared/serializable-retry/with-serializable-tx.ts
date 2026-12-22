import { Prisma, type PrismaClient } from '@prisma/client'
import { db } from '@/lib/db'

export type RetryOptions = {
  maxAttempts?: number
  baseDelayMs?: number
}

// A espera sorteada separa transações que colidiram juntas; com espera fixa elas colidem de novo.
const MAX_DELAY_MS = 400

export function isSerializableTransactionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const candidate = error as { code?: string; message?: string }
  return candidate.code === 'P2034' || candidate.message?.includes('40001') === true
}

export async function withSerializableRetry<T>(
  operation: () => Promise<T>,
  { maxAttempts = 3, baseDelayMs = 25 }: RetryOptions = {},
): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation()
    } catch (error) {
      if (!isSerializableTransactionError(error) || attempt === maxAttempts) throw error
      if (baseDelayMs > 0) {
        const teto = Math.min(baseDelayMs * (2 ** attempt), MAX_DELAY_MS)
        await new Promise(resolve => setTimeout(resolve, teto * (0.5 + Math.random() / 2)))
      }
    }
  }

  throw new Error('Transacao nao concluida')
}

export type TransactionCapableClient<Tx = Prisma.TransactionClient> = {
  $transaction<R>(
    fn: (tx: Tx) => Promise<R>,
    options?: { isolationLevel?: Prisma.TransactionIsolationLevel },
  ): Promise<R>
}

export type PrismaTx = Prisma.TransactionClient

/**
 * Executa uma transação Prisma obrigatoriamente com nível de isolamento Serializable
 * e retry automático para conflitos P2034 / SQLSTATE 40001.
 * Aceita tanto `(client, fn, options)` quanto `(fn, client = db, options)`.
 */
export async function withSerializableTx<T, Tx = Prisma.TransactionClient>(
  client: TransactionCapableClient<Tx> | PrismaClient,
  fn: (tx: Tx) => Promise<T>,
  options?: RetryOptions,
): Promise<T>
export async function withSerializableTx<T, Tx = Prisma.TransactionClient>(
  fn: (tx: Tx) => Promise<T>,
  client?: TransactionCapableClient<Tx> | PrismaClient,
  options?: RetryOptions,
): Promise<T>
export async function withSerializableTx<T, Tx = Prisma.TransactionClient>(
  arg1: TransactionCapableClient<Tx> | PrismaClient | ((tx: Tx) => Promise<T>),
  arg2?: ((tx: Tx) => Promise<T>) | TransactionCapableClient<Tx> | PrismaClient,
  options: RetryOptions = {},
): Promise<T> {
  const isFnFirst = typeof arg1 === 'function'
  const fn = (isFnFirst ? arg1 : arg2) as (tx: Tx) => Promise<T>
  const txClient = (isFnFirst ? (arg2 ?? db) : arg1) as TransactionCapableClient<Tx>

  return withSerializableRetry(
    () =>
      txClient.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }),
    options,
  )
}
