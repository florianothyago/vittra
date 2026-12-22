import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as login } from '@/app/api/auth/login/route'
import { POST as cadastrar } from '@/app/api/auth/register/route'
import { POST as aceitarConvite } from '@/app/api/auth/aceitar-convite/route'
import { POST as agendar } from '@/app/api/agendar/[slug]/route'
import { UnauthorizedError, ValidationError } from '@/shared/errors/domain-errors'
import { __reiniciarClientePostHog } from '../observability/posthog-server'

const mocks = vi.hoisted(() => ({
  login: vi.fn(), register: vi.fn(), acceptInvite: vi.fn(), create: vi.fn(), entrar: vi.fn(),
  captureImmediate: vi.fn(), tarefas: [] as (() => Promise<void>)[],
}))
vi.mock('next/server', async (original) => ({
  ...await original<typeof import('next/server')>(),
  after: (tarefa: () => Promise<void>) => { mocks.tarefas.push(tarefa) },
}))
vi.mock('posthog-node', () => ({ PostHog: class { captureImmediate = mocks.captureImmediate } }))
vi.mock('@/modules/identidade', () => ({ identidade: { login: mocks.login, register: mocks.register, acceptInvite: mocks.acceptInvite } }))
vi.mock('@/modules/agenda', () => ({
  agenda: { create: mocks.create },
  entrarListaEspera: mocks.entrar,
  resolvePublicSalon: async () => 'salao-interno',
  resumoMinhaReserva: async () => ({ dataHoraCivil: '2026-12-01T10:00', comoChegar: 'endereço privado' }),
}))
vi.mock('@/shared/http/public-booking', () => ({ publicActor: async () => 'cookie-privado' }))

const cliente = { clienteNome: 'Nome fictício', clienteTelefone: '47999999999', email: 'privado@example.test' }
const params = { params: Promise.resolve({ slug: 'salao-ficticio' }) }

function pedido(path: string, body: object = cliente) {
  return new Request(`https://fechou.test/api/${path}`, { method: 'POST', body: JSON.stringify(body) })
}

async function executarTarefas() {
  const tarefas = mocks.tarefas.splice(0)
  await Promise.all(tarefas.map((tarefa) => tarefa()))
}

describe('eventos de produto no servidor', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.tarefas.length = 0
    __reiniciarClientePostHog()
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN', 'phc_teste')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_HOST', 'https://example.test')
  })
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ['auth/login', login, mocks.login, 'user_logged_in', 200],
    ['auth/register', cadastrar, mocks.register, 'account_registered', 200],
    ['auth/aceitar-convite', aceitarConvite, mocks.acceptInvite, 'invite_accepted', 201],
  ] as const)('registra apenas sucesso em %s com o ID interno', async (path, rota, caso, evento, status) => {
    caso.mockResolvedValueOnce({ userId: 'usuario-interno', novaContaId: 'usuario-interno', sessionToken: 'jwt-privado', body: { ok: true, nome: 'privado' } })
    const resposta = await rota(pedido(path))
    expect(resposta.status).toBe(status)
    expect(await resposta.json()).toEqual({ ok: true, nome: 'privado' })
    expect(mocks.captureImmediate).not.toHaveBeenCalled()
    await executarTarefas()
    expect(mocks.captureImmediate).toHaveBeenCalledExactlyOnceWith({ event: evento, distinctId: 'usuario-interno' })

    caso.mockRejectedValueOnce(new UnauthorizedError('credencial inválida'))
    expect((await rota(pedido(path))).status).toBe(401)
    expect(mocks.tarefas).toHaveLength(0)
  })

  it('redefinir a senha pela rota de convite não conta como convite aceito', async () => {
    mocks.acceptInvite.mockResolvedValueOnce({ novaContaId: null, sessionToken: 'jwt-privado', body: { ok: true } })
    expect((await aceitarConvite(pedido('auth/aceitar-convite'))).status).toBe(201)
    expect(mocks.tarefas).toHaveLength(0)
  })

  it('reserva e espera novas emitem eventos anônimos com apenas o ID do salão', async () => {
    const reserva = { id: 'reserva-interna', accessToken: 'token-privado', horario: '10:00', profissional: 'Nome fictício' }
    mocks.create.mockImplementationOnce(async (_actor, _input, _key, criado) => { criado?.(); return reserva })
    mocks.entrar.mockResolvedValueOnce({ id: 'entrada-interna', posicao: 1, criada: true })
    expect((await agendar(pedido('agendar/salao'), params)).status).toBe(201)
    const espera = await agendar(pedido('agendar/salao', { ...cliente, listaEspera: { data: '2026-12-01', periodo: 'tarde' } }), params)
    expect(await espera.json()).toEqual({ listaEspera: { id: 'entrada-interna', posicao: 1 } })
    await executarTarefas()

    const dados = (evento: string) => ({
      event: evento,
      distinctId: expect.stringMatching(/^[0-9a-f-]{36}$/i),
      properties: { salon_id: 'salao-interno' },
      options: { process_person_profile: false },
    })
    expect(mocks.captureImmediate).toHaveBeenNthCalledWith(1, dados('public_booking_created'))
    expect(mocks.captureImmediate).toHaveBeenNthCalledWith(2, dados('public_waitlist_joined'))
    expect(mocks.captureImmediate.mock.calls[0][0].distinctId).not.toBe(mocks.captureImmediate.mock.calls[1][0].distinctId)
  })

  it('repetição de recibo, entrada existente e rejeição ficam sem novo evento', async () => {
    mocks.create.mockResolvedValueOnce({ id: 'reserva-interna' }).mockRejectedValueOnce(new ValidationError('horário inválido'))
    mocks.entrar.mockResolvedValueOnce({ id: 'entrada-interna', posicao: 1, criada: false })
    expect((await agendar(pedido('agendar/salao'), params)).status).toBe(201)
    expect((await agendar(pedido('agendar/salao'), params)).status).toBe(400)
    expect((await agendar(pedido('agendar/salao', { listaEspera: {} }), params)).status).toBe(201)
    expect(mocks.tarefas).toHaveLength(0)
  })

  it('uma falha de envio após a resposta não altera o cadastro', async () => {
    mocks.register.mockResolvedValue({ userId: 'interno', sessionToken: 'privado', body: { ok: true } })
    mocks.captureImmediate.mockRejectedValue(new Error('indisponível'))
    expect((await cadastrar(pedido('auth/register'))).status).toBe(200)
    await expect(executarTarefas()).resolves.toBeUndefined()
    expect(mocks.captureImmediate).toHaveBeenCalledOnce()
  })
})
