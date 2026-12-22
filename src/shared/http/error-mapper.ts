import { NextResponse } from 'next/server'
import { ConviteExpiradoError, DomainError } from '../errors/domain-errors'
import { capturarErroServidor, dadosSegurosDoErro } from '../observability/posthog-server'

export function errorToHttpResponse(error: unknown, fallbackMessage = 'Erro interno no servidor'): NextResponse {
  if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return NextResponse.json({erro:'Registro já existe',code:'CONFLICT'},{status:409})
  // Colisão que resistiu às novas tentativas: a transação foi desfeita e repetir é seguro.
  if (error && typeof error === 'object' && 'code' in error && error.code === 'P2034') {
    console.warn({ event: 'http_transaction_conflict', code: 'P2034' })
    return NextResponse.json({erro:'Muitas pessoas usando ao mesmo tempo. Tente de novo em alguns segundos.',code:'TRANSACTION_CONFLICT'},{status:503,headers:{'Retry-After':'2'}})
  }
  if (error instanceof SyntaxError) return NextResponse.json({erro:'JSON inválido',code:'VALIDATION_ERROR'},{status:400})
  if(error instanceof ConviteExpiradoError) return NextResponse.json({codigo:'CONVITE_EXPIRADO',salao:error.salao},{status:410})
  if (error instanceof DomainError) {
    const headers = new Headers()
    if (error.statusCode === 503) headers.set('Retry-After', '5')
    if (error.statusCode === 429 && 'retryAfterSeconds' in error && typeof error.retryAfterSeconds === 'number') {
      headers.set('Retry-After', String(error.retryAfterSeconds))
    }
    return NextResponse.json(
      {
        erro: error.message,
        code: error.code,
        ...(error.code==='FORA_DO_PRAZO_LINK' && 'contatoSalao' in error && typeof error.contatoSalao==='string' ? {contatoSalao:error.contatoSalao} : {}),
      },
      { status: error.statusCode, headers },
    )
  }

  // Só o que não é regra de negócio conhecida vira 500, e só isso é bug a investigar.
  const seguro = dadosSegurosDoErro(error)
  console.error({ event: 'http_internal_error', name: seguro.name, code: seguro.code ?? 'INTERNAL_SERVER_ERROR' })
  void capturarErroServidor(seguro, { origem: 'error-mapper' })
  return NextResponse.json(
    {
      erro: fallbackMessage,
      code: 'INTERNAL_SERVER_ERROR',
    },
    { status: 500 },
  )
}
