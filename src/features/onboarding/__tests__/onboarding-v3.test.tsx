// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ConviteAceite } from '../screens/convite-aceite'
import { OnboardingGestora } from '../screens/onboarding-gestora'
import { lerPreco, passoDeRetomada, regrasDaSenha, semanaInicial, telefoneEmTexto } from '../model/model'

const registrarEvento = vi.hoisted(() => vi.fn())
vi.mock('@/features/shared/analytics/posthog', () => ({ registrarEvento }))
const replace = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace }), usePathname: () => '/onboarding' }))

type Chamada = { url: string; method: string; body: Record<string, unknown> | undefined }
type Resposta = { status: number; body?: unknown }

const SALAO_NOVO = {
  id: 'salao-1', nome: 'Studio Exemplo', slug: 'studio-exemplo', timeZone: 'America/Sao_Paulo',
  endereco: null, comoChegar: null, comodidades: [], whatsapp: null, instagram: null,
  horaAbertura: 540, horaFechamento: 1140, cicloRetornoPadraoDias: 60, cooldownPromoDias: 15, reativacaoAuto: false,
}

let chamadas: Chamada[]
let gets: Record<string, unknown>
function instalar(rota: (c: Chamada) => Resposta | undefined = () => undefined) {
  chamadas = []
  globalThis.fetch = vi.fn(async (entrada: unknown, init?: RequestInit) => {
    const url = String(entrada)
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    const c = { url, method, body }
    chamadas.push(c)
    const r = rota(c) ?? (method === 'GET' && url in gets ? { status: 200, body: gets[url] } : undefined)
    if (!r) throw new Error(`fetch inesperado: ${method} ${url}`)
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } })
  }) as unknown as typeof fetch
}

function estadoServidor(over: Partial<Record<string, unknown>> = {}) {
  gets = {
    '/api/onboarding/status': { completo: false, profissionais: 0, servicos: 0, reguas: 0, pendencias: [] },
    '/api/configuracoes?secao=salao': SALAO_NOVO,
    '/api/configuracoes?secao=horarios': { horarios: [], feriados: [] },
    '/api/servicos': [],
    '/api/reguas': { servicos: [], adicionais: [] },
    '/api/profissionais': [],
    ...over,
  }
}

function montar(ui: React.ReactNode) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={cliente}>{ui}</QueryClientProvider>)
}

const escritas = () => chamadas.filter((c) => c.method !== 'GET')

// O jsdom deste projeto roda sem origem, então sem `localStorage`; um armazenamento em memória basta.
const guardado = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => guardado.get(k) ?? null,
  setItem: (k: string, v: string) => void guardado.set(k, v),
  removeItem: (k: string) => void guardado.delete(k),
  clear: () => guardado.clear(),
})
const sessaoGuardada = new Map<string, string>()
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => sessaoGuardada.get(k) ?? null,
  setItem: (k: string, v: string) => void sessaoGuardada.set(k, v),
  removeItem: (k: string) => void sessaoGuardada.delete(k),
  clear: () => sessaoGuardada.clear(),
})

beforeEach(() => {
  replace.mockReset()
  registrarEvento.mockClear()
  guardado.clear()
  sessaoGuardada.clear()
})
afterEach(() => cleanup())

describe('regras do primeiro acesso', () => {
  it('retoma no primeiro passo que falta, lido do servidor', () => {
    const base = { pendencias: [], salaoPreenchido: true, servicos: 2, servicosComRegua: 2, profissionais: 1 }
    expect(passoDeRetomada({ ...base, salaoPreenchido: false })).toBe(0)
    expect(passoDeRetomada({ ...base, pendencias: ['TIME_ZONE'] })).toBe(0)
    expect(passoDeRetomada({ ...base, pendencias: ['SCHEDULE'] })).toBe(1)
    expect(passoDeRetomada({ ...base, pendencias: ['BUSINESS_HOURS'] })).toBe(1)
    expect(passoDeRetomada({ ...base, servicosComRegua: 0 })).toBe(2)
    expect(passoDeRetomada({ ...base, profissionais: 0 })).toBe(3)
    expect(passoDeRetomada(base)).toBe(4)
    expect(passoDeRetomada({ ...base, completo:true, servicosComRegua:0 })).toBe(4)
    expect(passoDeRetomada({ ...base, completo:true, pendencias:['SERVICE_PROFESSIONAL'] })).toBe(4)
  })

  it('converte preço, telefone, semana e senha como o lab', () => {
    expect(lerPreco('R$ 1.170,50')).toBe(1170.5)
    expect(lerPreco('abc')).toBeNull()
    expect(telefoneEmTexto('47991203344')).toBe('(47) 99120-3344')
    expect(telefoneEmTexto('4733331200')).toBe('(47) 3333-1200')
    expect(semanaInicial([]).map((d) => d.abreMin)).toEqual([null, null, 540, 540, 540, 540, 480])
    expect(regrasDaSenha('12345678')).toEqual({ tamanho: true, naoSoNumero: false })
    expect(regrasDaSenha('senha123')).toEqual({ tamanho: true, naoSoNumero: true })
  })
})

describe('gestora cria o salão (onb-01 … onb-05)', () => {
  it('permite escolher e salvar serviços da profissional existente', async () => {
    estadoServidor({
      '/api/onboarding/status': { completo: false, profissionais: 1, servicos: 1, reguas: 1, pendencias: [{code:'SERVICE_PROFESSIONAL',entityId:'s1',action:'professionals'}] },
      '/api/configuracoes?secao=salao': { ...SALAO_NOVO, whatsapp: '4733331200' },
      '/api/configuracoes?secao=horarios': { horarios: semanaInicial([]), feriados: [] },
      '/api/servicos': [{ id: 's1', nome: 'Escova', categoria: 'Cabelo' }],
      '/api/reguas': { servicos: [{ id: 'r1', nome: 'Padrão', servicos: [{id:'s1',nome:'Escova'}] }], adicionais: [] },
      '/api/profissionais': [{id:'p1',nome:'Bruna',tipoVinculo:'comissionada',servicoIds:[]}],
    })
    instalar(c => c.method === 'PUT' && c.url === '/api/profissionais/p1/servicos' ? {status:200,body:{servicoIds:['s1']}} : undefined)
    montar(<OnboardingGestora salonId="salao-1" />)
    const escolha = await screen.findByRole('checkbox', {name:'Escova para Bruna'})
    expect((escolha as HTMLInputElement).checked).toBe(false)
    fireEvent.click(escolha)
    fireEvent.click(screen.getByRole('button', {name:'Continuar'}))
    await screen.findByRole('heading', {name:'Ainda faltam configurações'})
    expect(escritas().find(c=>c.url==='/api/profissionais/p1/servicos')?.body).toEqual({servicoIds:['s1']})
  })

  it('salão novo começa no passo 1 e salva nome, WhatsApp, endereço e fuso', async () => {
    estadoServidor()
    instalar((c) => (c.method === 'PUT' && c.url === '/api/configuracoes' ? { status: 200, body: { ...SALAO_NOVO, whatsapp: '4733331200', endereco: 'Rua A, 1' } } : undefined))
    montar(<OnboardingGestora salonId="salao-1" />)
    expect(await screen.findByRole('heading', { name: 'Como se chama o salão?' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('WhatsApp do salão'), { target: { value: '(47) 3333-1200' } })
    fireEvent.change(screen.getByLabelText('Endereço'), { target: { value: 'Rua A, 1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('heading', { name: 'Quando o salão abre?' })).toBeTruthy()
    expect(registrarEvento).toHaveBeenCalledExactlyOnceWith('onboarding_step_completed', { step: 1 })
    expect(escritas()[0].body).toEqual({
      secao: 'salao',
      dados: { nome: 'Studio Exemplo', whatsapp: '4733331200', endereco: 'Rua A, 1', timeZone: 'America/Sao_Paulo' },
    })
  })

  it('voltar e salvar de novo não repete o evento de conclusão do passo', async () => {
    estadoServidor()
    instalar((c) => {
      if (c.method !== 'PUT' || c.url !== '/api/configuracoes') return undefined
      const salao = { ...SALAO_NOVO, whatsapp: '4733331200' }
      gets['/api/configuracoes?secao=salao'] = salao
      return { status: 200, body: salao }
    })
    montar(<OnboardingGestora salonId="salao-1" />)
    await screen.findByRole('heading', { name: 'Como se chama o salão?' })
    fireEvent.change(screen.getByLabelText('WhatsApp do salão'), { target: { value: '(47) 3333-1200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await screen.findByRole('heading', { name: 'Quando o salão abre?' })
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    await screen.findByRole('heading', { name: 'Como se chama o salão?' })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await screen.findByRole('heading', { name: 'Quando o salão abre?' })

    expect(escritas()).toHaveLength(2)
    expect(registrarEvento).toHaveBeenCalledExactlyOnceWith('onboarding_step_completed', { step: 1 })
  })

  it('não emite para serviços já concluídos se ainda há um passo anterior pendente', async () => {
    const servicos = ['Corte feminino', 'Escova', 'Coloração'].map((nome, i) => ({ id: `s${i}`, nome, categoria: 'Cabelo' }))
    estadoServidor({
      '/api/servicos': servicos,
      '/api/reguas': { servicos: [{ id: 'r1', nome: 'Padrão', servicos }], adicionais: [] },
    })
    instalar()
    montar(<OnboardingGestora salonId="salao-1" />)
    await screen.findByRole('heading', { name: 'Como se chama o salão?' })
    const passos = screen.getByRole('navigation', { name: 'Passos do primeiro acesso' })
    fireEvent.click(within(passos).getByRole('button', { name: /Serviços/ }))
    await screen.findByRole('heading', { name: 'O que o salão faz?' })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await screen.findByRole('heading', { name: 'Quem trabalha com você?' })
    expect(registrarEvento).not.toHaveBeenCalled()
  })

  it('retoma em Serviços e não recria serviço que já existe; liga todos à régua do salão', async () => {
    estadoServidor({
      '/api/configuracoes?secao=salao': { ...SALAO_NOVO, whatsapp: '4733331200' },
      '/api/configuracoes?secao=horarios': { horarios: semanaInicial([]), feriados: [] },
      '/api/servicos': [{ id: 's-corte', nome: 'Corte feminino', categoria: 'Cabelo' }],
    })
    let novo = 0
    instalar((c) => {
      if (c.method === 'POST' && c.url === '/api/servicos') return { status: 201, body: { id: `s-${++novo}` } }
      if (c.method === 'POST' && c.url === '/api/reguas') return { status: 201, body: { id: 'r1' } }
      return undefined
    })
    montar(<OnboardingGestora salonId="salao-1" />)
    expect(await screen.findByRole('heading', { name: 'O que o salão faz?' })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Corte feminino' }).hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await screen.findByRole('heading', { name: 'Quem trabalha com você?' })
    const criados = escritas().filter((c) => c.url === '/api/servicos').map((c) => c.body?.nome)
    expect(criados).toEqual(['Escova', 'Coloração'])
    expect(escritas().find((c) => c.url === '/api/reguas')?.body).toEqual({
      tipo: 'servico', nome: 'Padrão', percentualA: 30, percentualB: 20, percentualC: 50, servicoIds: ['s-1', 's-2', 's-corte'],
    })
  })

  it('falha no meio não duplica: relê o servidor e a nova tentativa só cria o que faltou', async () => {
    estadoServidor({
      '/api/configuracoes?secao=salao': { ...SALAO_NOVO, whatsapp: '4733331200' },
      '/api/configuracoes?secao=horarios': { horarios: semanaInicial([]), feriados: [] },
    })
    let tentativa = 0
    instalar((c) => {
      if (c.method === 'POST' && c.url === '/api/servicos') {
        tentativa++
        if (c.body?.nome === 'Escova' && tentativa === 2) return { status: 503 }
        gets['/api/servicos'] = [...(gets['/api/servicos'] as unknown[]), { id: `s-${tentativa}`, nome: c.body?.nome, categoria: 'Cabelo' }]
        return { status: 201, body: { id: `s-${tentativa}` } }
      }
      if (c.method === 'POST' && c.url === '/api/reguas') return { status: 201, body: { id: 'r1' } }
      return undefined
    })
    montar(<OnboardingGestora salonId="salao-1" />)
    await screen.findByRole('heading', { name: 'O que o salão faz?' })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(registrarEvento).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Corte feminino' }).hasAttribute('disabled')).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await screen.findByRole('heading', { name: 'Quem trabalha com você?' })
    expect(registrarEvento).toHaveBeenCalledExactlyOnceWith('onboarding_step_completed', { step: 3 })
    const nomes = escritas().filter((c) => c.url === '/api/servicos').map((c) => c.body?.nome)
    expect(nomes).toEqual(['Corte feminino', 'Escova', 'Escova', 'Coloração'])
    expect(nomes.filter((n) => n === 'Corte feminino')).toHaveLength(1)
  })

  it('falha parcial em Equipe: a nova tentativa ainda emite onboarding_step_completed uma vez (THY-49)', async () => {
    estadoServidor({
      '/api/configuracoes?secao=salao': { ...SALAO_NOVO, whatsapp: '4733331200' },
      '/api/configuracoes?secao=horarios': { horarios: semanaInicial([]), feriados: [] },
      '/api/servicos': [{ id: 's1', nome: 'Escova', categoria: 'Cabelo' }],
      '/api/reguas': { servicos: [{ id: 'r1', nome: 'Padrão', servicos: [{ id: 's1', nome: 'Escova' }] }], adicionais: [] },
    })
    let criacoes = 0
    instalar((c) => {
      if (c.method === 'POST' && c.url === '/api/profissionais') {
        criacoes++
        if (c.body?.nome === 'Carla' && criacoes === 2) return { status: 503 }
        const id = `p${criacoes}`
        gets['/api/profissionais'] = [...(gets['/api/profissionais'] as unknown[]), { id, nome: c.body?.nome, tipoVinculo: 'comissionada', servicoIds: [] }]
        gets['/api/onboarding/status'] = { completo: false, profissionais: (gets['/api/profissionais'] as unknown[]).length, servicos: 1, reguas: 1, pendencias: [] }
        return { status: 201, body: { id } }
      }
      return undefined
    })
    montar(<OnboardingGestora salonId="salao-1" />)
    await screen.findByRole('heading', { name: 'Quem trabalha com você?' })
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Bruna' } })
    fireEvent.change(screen.getByLabelText('WhatsApp'), { target: { value: '(47) 99120-3344' } })
    fireEvent.click(screen.getByText('Adicionar profissional'))
    const nomes = screen.getAllByLabelText('Nome')
    const whats = screen.getAllByLabelText('WhatsApp')
    fireEvent.change(nomes[nomes.length - 1], { target: { value: 'Carla' } })
    fireEvent.change(whats[whats.length - 1], { target: { value: '(47) 99120-5566' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(registrarEvento).not.toHaveBeenCalled()
    await waitFor(() => expect(chamadas.filter((c) => c.method === 'GET' && c.url === '/api/onboarding/status').length).toBeGreaterThan(1))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await waitFor(() => expect(registrarEvento).toHaveBeenCalledExactlyOnceWith('onboarding_step_completed', { step: 4 }))
    expect(escritas().filter((c) => c.url === '/api/profissionais').map((c) => c.body?.nome)).toEqual(['Bruna', 'Carla', 'Carla'])
  })

  it('convida profissional nova com e-mail e mostra "Convite enviado"; fim marca o assistente como visto', async () => {
    estadoServidor({
      '/api/configuracoes?secao=salao': { ...SALAO_NOVO, whatsapp: '4733331200' },
      '/api/configuracoes?secao=horarios': { horarios: semanaInicial([]), feriados: [] },
      '/api/servicos': [{ id: 's1', nome: 'Escova', categoria: 'Cabelo' }],
      '/api/reguas': { servicos: [{ id: 'r1', nome: 'Padrão', servicos: [{ id: 's1', nome: 'Escova' }] }], adicionais: [] },
    })
    instalar((c) => {
      if (c.method === 'POST' && c.url === '/api/profissionais') return { status: 201, body: { id: 'p9' } }
      if (c.method === 'POST' && c.url === '/api/profissionais/convite') return { status: 201, body: { ok: true, conviteUrl: 'http://x/aceitar-convite?token=t', email: 'bruna@x.test', token: 't' } }
      return undefined
    })
    montar(<OnboardingGestora salonId="salao-1" />)
    await screen.findByRole('heading', { name: 'Quem trabalha com você?' })
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Bruna' } })
    fireEvent.change(screen.getByLabelText('WhatsApp'), { target: { value: '(47) 99120-3344' } })
    fireEvent.click(screen.getByRole('button', { name: 'Convidar' }))
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Informe o e-mail que ela vai usar para entrar.')
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'bruna@x.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Convidar' }))
    expect(await screen.findByText('Convite enviado')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Enviar pelo WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5547991203344\?text=/)
    expect(escritas().map((c) => [c.url, c.body])).toEqual([
      ['/api/profissionais', { nome: 'Bruna', whatsapp: '47991203344', tipoVinculo: 'comissionada' }],
      ['/api/profissionais/convite', { profissionalId: 'p9', email: 'bruna@x.test' }],
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('heading', { name: 'Ainda faltam configurações' })).toBeTruthy()
    expect(escritas().filter((c) => c.url === '/api/profissionais')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Ir para o Início' }))
    expect(window.localStorage.getItem('fechou:onboarding-visto:salao-1')).toBeNull()
    expect(replace).toHaveBeenCalledWith('/')
  })

  it('"Fazer depois" avança sem gravar e a barra lateral marca o passo atual', async () => {
    estadoServidor()
    instalar()
    montar(<OnboardingGestora salonId="salao-1" />)
    await screen.findByRole('heading', { name: 'Como se chama o salão?' })
    fireEvent.click(screen.getByRole('button', { name: 'Fazer depois' }))
    await screen.findByRole('heading', { name: 'Quando o salão abre?' })
    const passos = screen.getByRole('navigation', { name: 'Passos do primeiro acesso' })
    expect(within(passos).getByRole('button', { current: 'step' }).textContent).toContain('Horário')
    expect(escritas()).toHaveLength(0)
  })

  it('"Pular por agora" marca apenas na sessão e leva ao Início sem gravar no localStorage', async () => {
    estadoServidor()
    instalar()
    montar(<OnboardingGestora salonId="salao-1" />)
    await screen.findByRole('heading', { name: 'Como se chama o salão?' })
    fireEvent.click(screen.getByRole('button', { name: 'Pular por agora' }))
    expect(window.sessionStorage.getItem('fechou:onboarding-pulado:salao-1')).toBe('1')
    expect(window.localStorage.getItem('fechou:onboarding-visto:salao-1')).toBeNull()
    expect(replace).toHaveBeenCalledWith('/')
    expect(escritas()).toHaveLength(0)
  })
})

describe('profissional aceita o convite (onb-06 … onb-08)', () => {
  it('boas-vindas, senha do lab e entrada com atendimentos do dia', async () => {
    gets = {
      '/api/auth/aceitar-convite?token=tok': { ok: true, email: 'bruna@x.test', profissionalId: 'p1', profissionalNome: 'Bruna', salonNome: 'Studio Exemplo', whatsapp: '47991203344', convidadoPor: { nome: 'Marina' } },
      '/api/profissional/me': { linkPessoal: '/studio-exemplo/bruna' },
      '/api/profissional/agenda': { agendamentos: [{ horario: '09:00', status: 'agendado' }, { horario: '11:00', status: 'agendado' }] },
    }
    instalar((c) => (c.method === 'POST' ? { status: 201, body: { ok: true, redirect: '/profissional' } } : undefined))
    montar(<ConviteAceite token="tok" />)
    expect(await screen.findByRole('heading', { name: /te convidou/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'A Marina te convidou' })).toBeTruthy()
    expect(screen.getByText('para usar o Fechou no Studio Exemplo')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }))
    const senha = await screen.findByLabelText('Senha')
    expect(screen.getByText('Bruna · (47) 99120-3344')).toBeTruthy()
    const entrar = screen.getByRole('button', { name: 'Criar senha e entrar' })
    fireEvent.change(senha, { target: { value: '12345678' } })
    expect(entrar.hasAttribute('disabled')).toBe(true)
    fireEvent.change(senha, { target: { value: 'senha-forte' } })
    fireEvent.click(entrar)
    expect(await screen.findByRole('heading', { name: 'Tudo pronto, Bruna!' })).toBeTruthy()
    expect(chamadas.find((c) => c.method === 'POST')?.body).toEqual({ token: 'tok', senha: 'senha-forte' })
    expect(await screen.findByText(/\/studio-exemplo\/bruna$/)).toBeTruthy()
    expect(await screen.findByText('Hoje você tem 2 atendimentos. O primeiro é às 09:00.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ir para o meu dia' }))
    expect(replace).toHaveBeenCalledWith('/profissional')
  })

  it('profissional sem atendimentos hoje mostra texto sem horário', async () => {
    gets = {
      '/api/auth/aceitar-convite?token=tok-sem': { ok: true, email: 'bruna@x.test', profissionalId: 'p1', profissionalNome: 'Bruna', salonNome: 'Studio Exemplo' },
      '/api/profissional/me': { linkPessoal: '/studio-exemplo/bruna' },
      '/api/profissional/agenda': { agendamentos: [] },
    }
    instalar((c) => (c.method === 'POST' ? { status: 201, body: { ok: true, redirect: '/profissional' } } : undefined))
    montar(<ConviteAceite token="tok-sem" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Começar' }))
    const senha = await screen.findByLabelText('Senha')
    fireEvent.change(senha, { target: { value: 'senha-forte' } })
    fireEvent.click(screen.getByRole('button', { name: 'Criar senha e entrar' }))
    expect(await screen.findByRole('heading', { name: 'Tudo pronto, Bruna!' })).toBeTruthy()
    expect(await screen.findByText('Hoje você não tem atendimentos.')).toBeTruthy()
  })

  it('convite expirado mostra o pedido de novo convite pelo WhatsApp do salão', async () => {
    gets = {}
    instalar((c) =>
      c.url.startsWith('/api/auth/aceitar-convite')
        ? { status: 410, body: { codigo: 'CONVITE_EXPIRADO', salao: { nome: 'Studio Exemplo', whatsapp: '4733331200' } } }
        : undefined,
    )
    montar(<ConviteAceite token="velho" />)
    expect(await screen.findByRole('heading', { name: 'Este convite expirou' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Pedir novo convite' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/554733331200\?text=/)
  })

  it('recepcionista informa o nome junto com a senha; token inválido não mostra dados do salão', async () => {
    gets = { '/api/auth/aceitar-convite?token=rc': { ok: true, email: 'rc@x.test', role: 'recepcionista', salonNome: 'Studio Exemplo' } }
    instalar((c) => (c.method === 'POST' ? { status: 201, body: { ok: true, redirect: '/' } } : undefined))
    montar(<ConviteAceite token="rc" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Começar' }))
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha-forte' } })
    expect(screen.getByRole('button', { name: 'Criar senha e entrar' }).hasAttribute('disabled')).toBe(true)
    fireEvent.change(screen.getByLabelText('Seu nome'), { target: { value: 'Carla' } })
    fireEvent.click(screen.getByRole('button', { name: 'Criar senha e entrar' }))
    expect(await screen.findByRole('heading', { name: 'Tudo pronto, Carla!' })).toBeTruthy()
    expect(chamadas.find((c) => c.method === 'POST')?.body).toEqual({ token: 'rc', senha: 'senha-forte', nome: 'Carla' })
    cleanup()

    instalar((c) => (c.url.startsWith('/api/auth/aceitar-convite') ? { status: 400, body: { erro: 'Este link de convite está incompleto ou não vale mais.' } } : undefined))
    montar(<ConviteAceite token="ruim" />)
    expect(await screen.findByRole('heading', { name: 'Este link não funciona' })).toBeTruthy()
    expect(screen.getByText('Este link de convite está incompleto ou não vale mais. Peça à gestora do salão para enviar o convite de novo.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Pedir novo convite' })).toBeNull()
  })
})
