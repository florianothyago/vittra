import type { TenantRequestContext } from '../http/tenant-context'
import { randomUUID } from 'node:crypto'
import { after } from 'next/server'
import { PostHog } from 'posthog-node'
import { lerSessaoParaObservabilidade } from './sessao-equipe'

let cliente: PostHog | null | undefined

const NOMES_PRISMA = new Set([
  'PrismaClientKnownRequestError',
  'PrismaClientUnknownRequestError',
  'PrismaClientValidationError',
  'PrismaClientInitializationError',
  'PrismaClientRustPanicError',
])
const NOMES_JS = new Set(['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError', 'AggregateError'])

type ErroSeguro = { name: string; code?: string; frames?: string[] }

function extrairFrames(error: Error): string[] {
  const stack = error.stack
  const cabecalho = Error.prototype.toString.call(error)
  if (!stack?.startsWith(`${cabecalho}\n`)) return []

  // O cabeçalho pode ter várias linhas, inclusive texto que imita um frame.
  return stack.slice(cabecalho.length + 1).split('\n')
    .filter((linha) => /^ +at .+:\d+:\d+\)?$/.test(linha))
}

/** Preserva os frames da aplicação e descarta mensagem, causa e valores anexos. */
export function dadosSegurosDoErro(error: unknown): ErroSeguro {
  if (!(error instanceof Error)) return { name: 'Error' }
  const nome = error.name
  const prisma = NOMES_PRISMA.has(nome)
  const frames = extrairFrames(error)
  const seguro: ErroSeguro = { name: prisma || NOMES_JS.has(nome) ? nome : 'Error', frames }
  if (prisma) {
    const erroPrisma = error as Error & { code?: unknown; errorCode?: unknown }
    const codigo = erroPrisma.code ?? erroPrisma.errorCode
    if (typeof codigo === 'string' && /^P\d{4}$/.test(codigo)) seguro.code = codigo
  }
  return seguro
}

function obterCliente(): PostHog | null {
  if (cliente !== undefined) return cliente
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST
  cliente = token && host ? new PostHog(token, { host, captureTracingHeaders: false, requestTimeout: 3000, fetchRetryCount: 2 }) : null
  return cliente
}

/** Propriedades enviadas junto do erro. Use somente metadados estáticos da aplicação. */
type ContextoDoErro = Record<string, string>

export async function capturarErroServidor(
  erro: ErroSeguro,
  contexto: ContextoDoErro = {},
  sessao?: TenantRequestContext,
): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'edge') return
  try {
    if (!sessao && !(await lerSessaoParaObservabilidade())) return

    const excecao = new Error()
    excecao.name = erro.name
    excecao.stack = erro.frames?.length ? [erro.name, ...erro.frames].join('\n') : undefined
    obterCliente()?.captureException(excecao, {
      properties: { lado: 'servidor', ...contexto, ...(erro.code && { code: erro.code }) },
    })
  } catch {
    // Observabilidade nunca pode derrubar a requisição.
  }
}

type EventoProduto =
  | { evento: 'user_logged_in' | 'account_registered' | 'invite_accepted'; usuarioId: string }
  | { evento: 'public_booking_created' | 'public_waitlist_joined'; salonId: string }

/** Agenda o envio após a resposta, sem levar dados da requisição ao SDK. */
export function agendarEventoServidor(evento: EventoProduto): void {
  if (process.env.NEXT_RUNTIME === 'edge') return
  try {
    const posthog = obterCliente()
    if (!posthog) return

    after(async () => {
      try {
        if ('usuarioId' in evento) {
          await posthog.captureImmediate({ event: evento.evento, distinctId: evento.usuarioId })
        } else {
          await posthog.captureImmediate({
            event: evento.evento,
            distinctId: randomUUID(),
            properties: { salon_id: evento.salonId },
            options: { process_person_profile: false },
          })
        }
      } catch {
        // O envio é independente do resultado da operação.
      }
    })
  } catch {
    // O handler também pode ser chamado fora do ciclo de uma requisição Next.
  }
}

/** Apenas para testes. */
export function __reiniciarClientePostHog(): void {
  cliente = undefined
}
