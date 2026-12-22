import { expect, it, vi } from 'vitest'
import { errorToHttpResponse } from '@/shared/http/error-mapper'

it('registra somente tipo seguro e código do erro 500 localmente', () => {
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const error = new TypeError('senha e telefone fictícios')
    expect(errorToHttpResponse(error).status).toBe(500)
    expect(consoleError).toHaveBeenCalledWith({
      event: 'http_internal_error', name: 'TypeError', code: 'INTERNAL_SERVER_ERROR',
    })
  } finally {
    consoleError.mockRestore()
  }
})

it('responde 503 com pedido de nova tentativa quando a colisão de transações persiste', async () => {
  const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    const response = errorToHttpResponse(Object.assign(new Error('write conflict'), { code: 'P2034' }))
    expect(response.status).toBe(503)
    expect(response.headers.get('Retry-After')).toBe('2')
    expect((await response.json()).code).toBe('TRANSACTION_CONFLICT')
  } finally {
    consoleWarn.mockRestore()
  }
})
