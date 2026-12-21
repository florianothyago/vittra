import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/qa/posthog-server-error/route'
import { isAllowed } from '@/lib/authz'
import { __reiniciarClientePostHog } from '../observability/posthog-server'

const { captureException, headers } = vi.hoisted(() => ({
  captureException: vi.fn(),
  headers: vi.fn(),
}))
vi.mock('posthog-node', () => ({ PostHog: class { captureException = captureException } }))
vi.mock('next/headers', () => ({ headers }))

const rota = '/api/qa/posthog-server-error'

function requisicao(papel?: string, disparar = true) {
  const cabecalhos = new Headers()
  if (disparar) cabecalhos.set('x-vittra-qa', '1')
  if (papel) {
    cabecalhos.set('x-salon-id', 'salao-teste')
    cabecalhos.set('x-user-id', 'conta-teste')
    cabecalhos.set('x-user-role', papel)
    cabecalhos.set('x-session-version', '1')
  }
  const request = new Request(`https://vittra.test${rota}`, { method: 'POST', headers: cabecalhos })
  headers.mockResolvedValue(request.headers)
  return request
}

describe('rota temporária de QA do PostHog', () => {
  beforeEach(() => {
    captureException.mockClear()
    vi.stubEnv('VITTRA_QA_POSTHOG_SERVER_ERROR', '1')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN', 'phc_teste')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_HOST', 'https://us.i.posthog.com')
    vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    __reiniciarClientePostHog()
  })

  it('autoriza só POST de gestor no controle de acesso do aplicativo', () => {
    expect(isAllowed(rota, 'POST', 'gestor')).toBe(true)
    expect(isAllowed(rota, 'POST', 'profissional')).toBe(false)
    expect(isAllowed(rota, 'POST', 'recepcionista')).toBe(false)
    expect(isAllowed(rota, 'GET', 'gestor')).toBe(false)
  })

  it('fica indisponível sem ativação explícita', async () => {
    vi.stubEnv('VITTRA_QA_POSTHOG_SERVER_ERROR', '')
    expect((await POST(requisicao('gestor'))).status).toBe(404)
    expect(captureException).not.toHaveBeenCalled()
  })

  it.each([
    ['sem sessão', undefined, true, 401],
    ['recepção', 'recepcionista', true, 403],
    ['sem confirmação no cabeçalho', 'gestor', false, 404],
  ] as const)('bloqueia %s sem enviar erro ao PostHog', async (_caso, papel, disparar, status) => {
    expect((await POST(requisicao(papel, disparar))).status).toBe(status)
    expect(captureException).not.toHaveBeenCalled()
  })

  it('devolve 500 genérico e encaminha uma exceção de servidor sem a mensagem original', async () => {
    const resposta = await POST(requisicao('gestor'))
    expect(resposta.status).toBe(500)
    expect(await resposta.json()).toEqual({ erro: 'Erro interno no servidor', code: 'INTERNAL_SERVER_ERROR' })
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ message: '', stack: expect.stringContaining('posthog-server-error') }),
      { properties: { lado: 'servidor', origem: 'error-mapper' } },
    ))
  })
})
