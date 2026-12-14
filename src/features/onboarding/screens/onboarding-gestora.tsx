'use client'

import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import {
  CalendarPlusIcon,
  CheckIcon,
  ChevronRightIcon,
  EyeIcon,
  LayersIcon,
  LinkIcon,
  LoaderCircleIcon,
  MessageCircleIcon,
  PlusIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { ReadStateView } from '@/components/v3'
import { focusRing } from '@/components/v3/focus'
import { ServicosDaProfissional } from '../components/servicos-da-profissional'
import { registrarEvento } from '@/features/shared/analytics/posthog'
import { carregarSecao, salvarSecao, type ConfigFeriado, type ConfigSalao } from '@/features/configuracoes'
import { qk, toReadState } from '@/features/shared/query'
import { linkWhatsApp } from '@/features/shared/formato'
import { cn } from '@/lib/utils'
import {
  carregarProfissionais,
  carregarReguasDeServico,
  carregarServicos,
  convidarProfissional,
  criarProfissional,
  criarReguaPadrao,
  criarServico,
  salvarHabilitacoes,
  loadOnboardingReadiness,
  OnboardingApiError,
  vincularRegua,
  type ProfissionalExistente,
  type ReguaExistente,
  type ServicoExistente,
} from '../api/onboarding-client'
import {
  AREAS,
  DIAS_CURTOS,
  FUSOS,
  MODELOS,
  PASSOS,
  duracaoCurta,
  hhmm,
  horarioPadrao,
  lerPreco,
  mesmoNome,
  progressoDoOnboarding,
  precoEmTexto,
  semanaInicial,
  soDigitos,
  telefoneEmTexto,
  whatsappValido,
  type Area,
  type DiaDoSalao,
  type Passo,
} from '../model/model'

interface EstadoInicial {
  salao: ConfigSalao
  horarios: DiaDoSalao[]
  feriados: ConfigFeriado[]
  servicos: ServicoExistente[]
  reguas: ReguaExistente[]
  profissionais: ProfissionalExistente[]
  progresso: ReturnType<typeof progressoDoOnboarding>
  completo: boolean
  pendencias: {code:string;entityId?:string}[]
}

async function carregarEstado(signal: AbortSignal): Promise<EstadoInicial> {
  const [status, salao, horarios, servicos, reguas, profissionais] = await Promise.all([
    loadOnboardingReadiness(signal),
    carregarSecao('salao', signal),
    carregarSecao('horarios', signal),
    carregarServicos(signal),
    carregarReguasDeServico(signal),
    carregarProfissionais(signal),
  ])
  const ligados = new Set<string>()
  for (const r of reguas) {
    for (const s of r.servicos) ligados.add(s.id)
    if (r.tipoId) ligados.add(r.tipoId)
  }
  return {
    salao,
    completo: status.completo,
    pendencias: status.pendencias,
    horarios: horarios.horarios,
    feriados: horarios.feriados,
    servicos,
    reguas,
    profissionais,
    progresso: progressoDoOnboarding({
      completo: status.completo,
      pendencias: status.pendencias.map((p) => p.code),
      salaoPreenchido: Boolean(salao.whatsapp || salao.endereco),
      servicos: servicos.length,
      servicosComRegua: servicos.filter((s) => ligados.has(s.id)).length,
      profissionais: profissionais.length,
    }),
  }
}

function mensagemDeErro(erro: unknown): string {
  if (erro instanceof OnboardingApiError && erro.detalhe) return erro.detalhe
  if (erro && typeof erro === 'object' && 'detalhe' in erro && typeof erro.detalhe === 'string' && erro.detalhe) return erro.detalhe
  if (erro && typeof erro === 'object' && 'kind' in erro && erro.kind === 'network') return 'Sem conexão. Confira a internet e tente de novo.'
  return 'Não foi possível salvar agora. Tente de novo.'
}

// ---------- peças visuais (classes do lab: .field3, .tile, .pbtn) ----------
const campo = cn(
  'h-12 w-full rounded-[14px] border-0 bg-white px-4 text-title-sm text-ink shadow-soft ring-1 ring-inset ring-ink/8 placeholder:text-ink-3',
  focusRing,
)

function Campo3({ rotulo, className, ...props }: React.ComponentProps<'input'> & { rotulo: string }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="pl-1 text-body-sm font-medium text-ink-2">{rotulo}</span>
      <input className={campo} {...props} />
    </label>
  )
}

const botaoBase = cn('inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-title-sm font-semibold disabled:opacity-50', focusRing)
const botoes = {
  roxo: cn(botaoBase, 'bg-action text-white shadow-[0_10px_24px_-10px_rgba(144,122,214,.8)]'),
  linha: cn(botaoBase, 'bg-white/70 text-ink ring-1 ring-inset ring-ink/12'),
  suave: cn(botaoBase, 'bg-ink/7 text-ink'),
}

function CartaoBranco({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('rounded-[20px] bg-white/90 shadow-soft ring-1 ring-inset ring-ink/6', className)}>{children}</div>
}

function Avatar({ nome }: { nome: string }) {
  const inicial = nome.trim().charAt(0).toUpperCase() || '?'
  return (
    <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-full bg-purple-50 text-body-lg font-semibold text-purple-ink">
      {inicial}
    </span>
  )
}

function Etiqueta({ children, tom }: { children: React.ReactNode; tom: 'espera' | 'ok' }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 flex-none items-center rounded-full px-2.5 text-caption font-semibold',
        tom === 'ok' ? 'bg-green-50 text-green-ink' : 'bg-amber-50 text-amber-ink',
      )}
    >
      {children}
    </span>
  )
}

// ---------- passo 1: salão ----------

interface Salao {
  nome: string
  whatsapp: string
  endereco: string
  timeZone: string
}

function PassoSalao({ valor, mudar }: { valor: Salao; mudar: (v: Partial<Salao>) => void }) {
  const fusoConhecido = FUSOS.some(([id]) => id === valor.timeZone)
  return (
    <>
      <h2 className="mb-1.5 text-[26px] font-semibold tracking-[-0.02em] text-ink">Como se chama o salão?</h2>
      <p className="mb-5 text-body-lg text-ink-2">Esses dados aparecem na vitrine e nas mensagens para as clientes.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo3 rotulo="Nome do salão" value={valor.nome} onChange={(e) => mudar({ nome: e.target.value })} autoComplete="organization" />
        <Campo3
          rotulo="WhatsApp do salão"
          value={valor.whatsapp}
          onChange={(e) => mudar({ whatsapp: e.target.value })}
          inputMode="tel"
          placeholder="(47) 3333-1200"
          aria-invalid={!whatsappValido(valor.whatsapp)}
        />
      </div>
      <Campo3
        rotulo="Endereço"
        className="mt-3"
        value={valor.endereco}
        onChange={(e) => mudar({ endereco: e.target.value })}
        maxLength={200}
        placeholder="Rua, número · Cidade"
      />
      <div className="mt-2.5 flex flex-wrap items-center gap-1 pl-0.5 text-meta text-ink-3">
        <label htmlFor="onb-fuso">Fuso horário:</label>
        <select
          id="onb-fuso"
          value={valor.timeZone}
          onChange={(e) => mudar({ timeZone: e.target.value })}
          className={cn('rounded-md bg-transparent pr-1 text-meta font-medium text-ink-2 underline decoration-dotted underline-offset-2', focusRing)}
        >
          {fusoConhecido ? null : <option value={valor.timeZone}>{valor.timeZone}</option>}
          {FUSOS.map(([id, rotulo]) => (
            <option key={id} value={id}>
              {rotulo}
            </option>
          ))}
        </select>
        <span>. Só aparece aqui no primeiro acesso.</span>
      </div>
    </>
  )
}

// ---------- passo 2: horário ----------

function PassoHorario({ dias, alternar }: { dias: DiaDoSalao[]; alternar: (dia: number) => void }) {
  return (
    <>
      <h2 className="mb-1.5 text-[26px] font-semibold tracking-[-0.02em] text-ink">Quando o salão abre?</h2>
      <p className="mb-5 text-body-lg text-ink-2">A agenda online só mostra horários dentro disso. Feriados você adiciona depois.</p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {dias.map((d) => {
          const aberto = d.abreMin !== null && d.fechaMin !== null
          return (
            <button
              key={d.diaSemana}
              type="button"
              aria-pressed={aberto}
              onClick={() => alternar(d.diaSemana)}
              className={cn(
                'flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[16px] px-1 py-3.5 text-center shadow-soft ring-1 ring-inset transition-colors',
                aberto ? 'bg-purple-50 text-purple-ink ring-purple/40' : 'bg-white/90 text-ink-3 ring-ink/6',
                focusRing,
              )}
            >
              <b className={cn('text-body-lg font-semibold', aberto ? 'text-purple-ink' : 'text-ink')}>{DIAS_CURTOS[d.diaSemana]}</b>
              <span className="text-meta">{aberto ? `${hhmm(d.abreMin!)}–${hhmm(d.fechaMin!)}` : 'fechado'}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

// ---------- passo 3: serviços ----------

interface Servicos {
  area: Area
  marcados: Record<string, boolean>
  precos: Record<string, string>
}

function marcacaoInicial(area: Area): Pick<Servicos, 'marcados' | 'precos'> {
  const marcados: Record<string, boolean> = {}
  const precos: Record<string, string> = {}
  MODELOS[area].forEach((m, i) => {
    marcados[m.nome] = i < 3
    precos[m.nome] = precoEmTexto(m.preco)
  })
  return { marcados, precos }
}

function PassoServicos({
  valor,
  mudar,
  existentes,
}: {
  valor: Servicos
  mudar: (v: Servicos) => void
  existentes: ServicoExistente[]
}) {
  const jaTem = (nome: string) => existentes.some((s) => mesmoNome(s.nome, nome))
  return (
    <>
      <h2 className="mb-1.5 text-[26px] font-semibold tracking-[-0.02em] text-ink">O que o salão faz?</h2>
      <p className="mb-5 text-body-lg text-ink-2">Comece com uma lista pronta e ajuste o preço. Dá para incluir fotos e mais serviços depois.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Área do salão">
        {AREAS.map((area) => (
          <button
            key={area}
            type="button"
            aria-pressed={valor.area === area}
            onClick={() => mudar({ area, ...marcacaoInicial(area) })}
            className={cn(
              'h-10 rounded-full bg-white/90 px-3.5 text-body font-medium text-ink shadow-soft ring-1 ring-inset ring-ink/6',
              valor.area === area && 'font-semibold text-purple-ink ring-2 ring-purple',
              focusRing,
            )}
          >
            {area}
          </button>
        ))}
      </div>
      <CartaoBranco className="mt-3 px-3.5">
        {MODELOS[valor.area].map((m) => {
          const cadastrado = jaTem(m.nome)
          const marcado = cadastrado || Boolean(valor.marcados[m.nome])
          const precoInvalido = marcado && !cadastrado && lerPreco(valor.precos[m.nome] ?? '') === null
          return (
            <div key={m.nome} className="flex items-center gap-3 border-b border-hair py-2.5 last:border-b-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={marcado}
                aria-label={m.nome}
                disabled={cadastrado}
                onClick={() => mudar({ ...valor, marcados: { ...valor.marcados, [m.nome]: !valor.marcados[m.nome] } })}
                className={cn('flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-[10px] text-left', focusRing)}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid size-[22px] flex-none place-items-center rounded-[7px] ring-1 ring-inset',
                    marcado ? 'bg-purple text-white ring-purple' : 'bg-white ring-ink/18',
                  )}
                >
                  {marcado ? <CheckIcon className="size-3" strokeWidth={2.8} /> : null}
                </span>
                <span className="min-w-0">
                  <b className={cn('block text-body-lg font-semibold', marcado ? 'text-purple-ink' : 'text-ink')}>{m.nome}</b>
                  <span className="block text-meta text-ink-3">{cadastrado ? 'Já cadastrado' : duracaoCurta(m.duracaoMinutos)}</span>
                </span>
              </button>
              {cadastrado ? (
                <Etiqueta tom="ok">Cadastrado</Etiqueta>
              ) : (
                <input
                  aria-label={`Preço de ${m.nome}`}
                  aria-invalid={precoInvalido}
                  inputMode="decimal"
                  value={valor.precos[m.nome] ?? ''}
                  onChange={(e) => mudar({ ...valor, precos: { ...valor.precos, [m.nome]: e.target.value } })}
                  className={cn(
                    'h-10 w-24 rounded-[10px] bg-white px-2 text-center text-body-sm text-ink ring-1 ring-inset ring-ink/12',
                    precoInvalido && 'ring-red',
                    focusRing,
                  )}
                />
              )}
            </div>
          )
        })}
      </CartaoBranco>
      <CartaoBranco className="mt-3 p-3.5">
        <b className="text-body font-semibold text-ink">Divisão padrão: 30% salão · 20% produto · 50% quem executa</b>
        <p className="mt-1 text-meta text-ink-3">
          Num serviço de R$ 100: salão R$ 30, produto R$ 20, profissional R$ 50. Você ajusta em Cadastros › Réguas.
        </p>
      </CartaoBranco>
    </>
  )
}

// ---------- passo 4: equipe ----------

interface LinhaNova {
  chave: number
  nome: string
  whatsapp: string
  email: string
  profissionalId: string | null
  servicoIds: string[]
  selecaoAlterada: boolean
  conviteUrl: string | null
  enviando: boolean
  erro: string | null
}

function linhaVazia(chave: number): LinhaNova {
  return { chave, nome: '', whatsapp: '', email: '', profissionalId: null, servicoIds: [], selecaoAlterada: false, conviteUrl: null, enviando: false, erro: null }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
function vinculoEmTexto(v: string) {
  return v === 'sublocada' ? 'Sublocada' : v === 'comissionada' ? 'Comissionada' : v
}

function EnviarConvite({ url, whatsapp, nome }: { url: string; whatsapp: string; nome: string }) {
  const texto = `Oi${nome ? `, ${nome.split(' ')[0]}` : ''}! Este é o seu convite para usar o Fechou no salão. Ele vale 48 horas: ${url}`
  const conversa = linkWhatsApp(whatsapp, texto)
  if (conversa) {
    return (
      <a href={conversa} target="_blank" rel="noreferrer" className={cn('text-label font-semibold text-purple-ink underline-offset-2 hover:underline', focusRing)}>
        Enviar pelo WhatsApp
      </a>
    )
  }
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(url).then(
          () => toast('Link do convite copiado'),
          () => toast('Não foi possível copiar o link do convite'),
        )
      }}
      className={cn('text-label font-semibold text-purple-ink', focusRing)}
    >
      Copiar convite
    </button>
  )
}

function PassoEquipe({
  existentes,
  servicosDisponiveis, selecoes, mudarSelecao,
  emails,
  mudarEmail,
  convidarExistente,
  convitesExistentes,
  linhas,
  mudarLinha,
  convidarNova,
  adicionar,
}: {
  existentes: ProfissionalExistente[]
  servicosDisponiveis: ServicoExistente[]
  selecoes: Record<string, string[]>
  mudarSelecao: (id: string, ids: string[]) => void
  emails: Record<string, string>
  mudarEmail: (id: string, email: string) => void
  convidarExistente: (p: ProfissionalExistente) => void
  convitesExistentes: Record<string, { url: string | null; enviando: boolean; erro: string | null }>
  linhas: LinhaNova[]
  mudarLinha: (chave: number, v: Partial<LinhaNova>) => void
  convidarNova: (chave: number) => void
  adicionar: () => void
}) {
  return (
    <>
      <h2 className="mb-1.5 text-[26px] font-semibold tracking-[-0.02em] text-ink">Quem trabalha com você?</h2>
      <p className="mb-5 text-body-lg text-ink-2">
        Cada profissional recebe um convite para criar a própria senha. Você não precisa saber a senha de ninguém.
      </p>
      <CartaoBranco className="px-3.5">
        {existentes.map((p) => {
          const convite = convitesExistentes[p.id]
          const status = convite?.url ? 'convite_enviado' : (p.acesso?.status ?? 'sem_acesso')
          return (
            <div key={p.id} className="flex flex-wrap items-center gap-3 border-b border-hair py-2.5">
              <Avatar nome={p.nome} />
              <div className="min-w-0 flex-1 basis-40">
                <b className="block truncate text-body-lg font-semibold text-ink">{p.nome}</b>
                <span className="block text-meta text-ink-3">{telefoneEmTexto(p.whatsapp) || 'sem WhatsApp'}</span>
              </div>
              <ServicosDaProfissional nome={p.nome} servicos={servicosDisponiveis} marcados={selecoes[p.id] ?? p.servicoIds} onChange={(ids) => mudarSelecao(p.id, ids)} />
              {status === 'sem_acesso' ? (
                <input
                  aria-label={`E-mail de ${p.nome}`}
                  type="email"
                  placeholder="E-mail para entrar"
                  value={emails[p.id] ?? ''}
                  onChange={(e) => mudarEmail(p.id, e.target.value)}
                  className={cn('h-10 w-52 max-w-full rounded-[10px] bg-white px-3 text-body-sm ring-1 ring-inset ring-ink/12', focusRing)}
                />
              ) : null}
              <Etiqueta tom="espera">{vinculoEmTexto(p.tipoVinculo)}</Etiqueta>
              {status === 'usa_app' ? <Etiqueta tom="ok">Usa o app</Etiqueta> : null}
              {status === 'convite_enviado' ? <Etiqueta tom="ok">Convite enviado</Etiqueta> : null}
              {status === 'sem_acesso' ? (
                <button type="button" disabled={convite?.enviando} onClick={() => convidarExistente(p)} className={cn(botoes.roxo, 'h-9 px-4 text-body-sm')}>
                  {convite?.enviando ? <LoaderCircleIcon className="size-4 animate-spin" aria-hidden="true" /> : null}
                  Convidar
                </button>
              ) : null}
              {convite?.url ? <EnviarConvite url={convite.url} whatsapp={p.whatsapp ?? ''} nome={p.nome} /> : null}
              {convite?.erro ? (
                <p role="alert" className="w-full text-meta text-red-ink">
                  {convite.erro}
                </p>
              ) : null}
            </div>
          )
        })}
        {linhas.map((l) => (
          <div key={l.chave} className="flex flex-wrap items-center gap-3 border-b border-hair py-2.5">
            <Avatar nome={l.nome || '?'} />
            <div className="grid min-w-0 flex-1 basis-72 grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                aria-label="Nome"
                placeholder="Nome"
                value={l.nome}
                disabled={Boolean(l.profissionalId)}
                onChange={(e) => mudarLinha(l.chave, { nome: e.target.value, erro: null })}
                className={cn('h-10 rounded-[10px] bg-white px-3 text-body-sm ring-1 ring-inset ring-ink/12 disabled:opacity-70', focusRing)}
              />
              <input
                aria-label="WhatsApp"
                placeholder="WhatsApp"
                inputMode="tel"
                value={l.whatsapp}
                disabled={Boolean(l.profissionalId)}
                onChange={(e) => mudarLinha(l.chave, { whatsapp: e.target.value, erro: null })}
                className={cn('h-10 rounded-[10px] bg-white px-3 text-body-sm ring-1 ring-inset ring-ink/12 disabled:opacity-70', focusRing)}
              />
              <input
                aria-label="E-mail"
                placeholder="E-mail para entrar"
                type="email"
                value={l.email}
                disabled={Boolean(l.conviteUrl)}
                onChange={(e) => mudarLinha(l.chave, { email: e.target.value, erro: null })}
                className={cn('h-10 rounded-[10px] bg-white px-3 text-body-sm ring-1 ring-inset ring-ink/12 disabled:opacity-70', focusRing)}
              />
            </div>
            <ServicosDaProfissional nome={l.nome || 'nova profissional'} servicos={servicosDisponiveis} marcados={l.servicoIds} onChange={(ids) => mudarLinha(l.chave, { selecaoAlterada: true, servicoIds: ids })} />
            <Etiqueta tom="espera">Comissionada</Etiqueta>
            {l.conviteUrl ? (
              <>
                <Etiqueta tom="ok">Convite enviado</Etiqueta>
                <EnviarConvite url={l.conviteUrl} whatsapp={l.whatsapp} nome={l.nome} />
              </>
            ) : (
              <button type="button" disabled={l.enviando} onClick={() => convidarNova(l.chave)} className={cn(botoes.roxo, 'h-9 px-4 text-body-sm')}>
                {l.enviando ? <LoaderCircleIcon className="size-4 animate-spin" aria-hidden="true" /> : null}
                Convidar
              </button>
            )}
            {l.erro ? (
              <p role="alert" className="w-full text-meta text-red-ink">
                {l.erro}
              </p>
            ) : null}
          </div>
        ))}
        <button type="button" onClick={adicionar} className={cn('flex min-h-14 w-full items-center gap-3 rounded-chip py-2.5 text-left', focusRing)}>
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-purple-50 text-purple-ink">
            <PlusIcon className="size-4" strokeWidth={2.2} />
          </span>
          <b className="text-body-lg font-semibold text-purple-ink">Adicionar profissional</b>
        </button>
      </CartaoBranco>
      <p className="mt-2.5 text-meta text-ink-3">Vínculo (comissionada ou sublocada) e repasse você ajusta depois em Cadastros › Equipe.</p>
    </>
  )
}

// ---------- passo 5: link pronto ----------

function linkPublico(slug: string): string {
  const origem = typeof window === 'undefined' ? '' : window.location.origin
  return `${origem}/${slug}/agendar`
}

async function baixarQr(slug: string) {
  try {
    const { toDataURL } = await import('qrcode')
    const url = await toDataURL(linkPublico(slug), { width: 768, margin: 2, color: { dark: '#1A1C23', light: '#FFFFFF' } })
    const a = document.createElement('a')
    a.href = url
    a.download = `qr-${slug}.png`
    a.click()
    toast('QR code baixado para imprimir no balcão')
  } catch {
    toast('Não foi possível gerar o QR code agora')
  }
}

function PassoLink({ slug, completo, pendencias, servicos }: { slug: string; completo:boolean; pendencias:{code:string;entityId?:string}[]; servicos:ServicoExistente[] }) {
  const router = useRouter()
  const pilula = cn(
    'inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/20 px-3 text-meta font-medium text-white ring-1 ring-inset ring-white/30 backdrop-blur-sm',
    focusRing,
  )
  const semProtocolo = linkPublico(slug).replace(/^https?:\/\//, '').replace(/\/agendar$/, '')
  const proximos: Array<[React.ReactNode, string, string, () => void]> = [
    [<EyeIcon key="i" className="size-4" />, 'Adicionar fotos aos serviços', 'serviço com foto vende mais na vitrine', () => router.push('/cadastros')],
    [<MessageCircleIcon key="i" className="size-4" />, 'Conectar o WhatsApp', 'para confirmações e lembretes saírem sozinhos', () => router.push('/configuracoes')],
    [<CalendarPlusIcon key="i" className="size-4" />, 'Fazer uma reserva de teste', 'veja o que a cliente recebe', () => window.open(`/${slug}/agendar`, '_blank', 'noopener')],
  ]
  return (
    <>
      <h2 className="mb-1.5 text-[26px] font-semibold tracking-[-0.02em] text-ink">{completo ? 'Pronto! Seu salão já recebe reservas' : 'Ainda faltam configurações'}</h2>
      {pendencias.filter(p=>p.entityId).map(p=><p key={`${p.code}-${p.entityId}`} className="text-sm text-ink-2">{servicos.find(s=>s.id===p.entityId)?.nome ?? p.entityId}: {p.code==='APPLICABLE_COMMISSION_RULE'?'configure a regra de comissão':'escolha uma profissional habilitada'}</p>)}
      <p className="mb-5 text-body-lg text-ink-2">Coloque o link na bio do Instagram e no WhatsApp do salão.</p>
      <section aria-label="Link do salão" className="glass-accent rounded-tile p-[18px] text-white">
        <div className="text-label text-white/80">Link do salão</div>
        <div className="mt-1.5 text-heading font-semibold break-all">{semProtocolo}</div>
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            className={pilula}
            onClick={() => {
              void navigator.clipboard?.writeText(linkPublico(slug)).then(
                () => toast('Link copiado'),
                () => toast('Não foi possível copiar. Selecione o link e copie à mão.'),
              )
            }}
          >
            <LinkIcon className="size-[13px]" aria-hidden="true" />
            Copiar
          </button>
          <button type="button" className={pilula} onClick={() => void baixarQr(slug)}>
            <LayersIcon className="size-[13px]" aria-hidden="true" />
            QR code para o balcão
          </button>
          <a className={pilula} href={`/${slug}/agendar`} target="_blank" rel="noreferrer">
            <EyeIcon className="size-[13px]" aria-hidden="true" />
            Ver como cliente
          </a>
        </div>
      </section>
      <div className="mx-0.5 mt-[18px] mb-2 text-body-sm text-ink-2">Próximos passos (quando der)</div>
      <CartaoBranco className="px-3.5">
        {proximos.map(([icone, titulo, apoio, abrir]) => (
          <button
            key={titulo}
            type="button"
            onClick={abrir}
            className={cn('flex min-h-[60px] w-full items-center gap-3 border-b border-hair py-2.5 text-left last:border-b-0', focusRing)}
          >
            <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-full bg-ink/6 text-ink-2">
              {icone}
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-body-lg font-semibold text-ink">{titulo}</b>
              <span className="block text-meta text-ink-3">{apoio}</span>
            </span>
            <ChevronRightIcon className="size-4 text-ink-3" aria-hidden="true" />
          </button>
        ))}
      </CartaoBranco>
    </>
  )
}


function Assistente({ inicial, salonId, recarregar }: { inicial: EstadoInicial; salonId: string; recarregar: () => Promise<EstadoInicial | undefined> }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const [estado, setEstado] = React.useState(inicial)
  const [passo, setPasso] = React.useState<Passo>(inicial.progresso.retomada)
  const [salvando, setSalvando] = React.useState(false)
  const [erro, setErro] = React.useState<string | null>(null)
  const tituloRef = React.useRef<HTMLDivElement>(null)
  const falhaParcial = React.useRef<Passo | null>(null) // THY-49: passo que falhou no meio sem estar concluído antes

  const [salao, setSalao] = React.useState<Salao>({
    nome: inicial.salao.nome,
    whatsapp: telefoneEmTexto(inicial.salao.whatsapp),
    endereco: inicial.salao.endereco ?? '',
    timeZone: inicial.salao.timeZone ?? 'America/Sao_Paulo',
  })
  const [dias, setDias] = React.useState<DiaDoSalao[]>(() => semanaInicial(inicial.horarios))
  const [servicos, setServicos] = React.useState<Servicos>(() => {
    const comCategoria = inicial.servicos.find((s) => AREAS.includes(s.categoria as Area))
    const area = (comCategoria?.categoria as Area | undefined) ?? 'Cabelo'
    return { area, ...marcacaoInicial(area) }
  })
  const [linhas, setLinhas] = React.useState<LinhaNova[]>(() => (inicial.profissionais.length ? [] : [linhaVazia(0)]))
  const [selecoes, setSelecoes] = React.useState<Record<string,string[]>>({})
  const [emails, setEmails] = React.useState<Record<string, string>>({})
  const [convitesExistentes, setConvitesExistentes] = React.useState<
    Record<string, { url: string | null; enviando: boolean; erro: string | null }>
  >({})
  const proximaChave = React.useRef(1)

  React.useEffect(() => {
    tituloRef.current?.focus()
  }, [passo])

  const irPara = (p: Passo) => {
    setErro(null)
    setPasso(p)
  }

  async function atualizar() {
    const novo = await recarregar()
    if (novo) setEstado(novo)
    return novo
  }

  async function salvarSalao() {
    const nome = salao.nome.trim()
    if (!nome) throw new Error('Informe o nome do salão.')
    if (!whatsappValido(salao.whatsapp)) throw new Error('WhatsApp do salão: use DDD e número (10 a 13 dígitos).')
    await salvarSecao('salao', {
      nome,
      whatsapp: soDigitos(salao.whatsapp) || null,
      endereco: salao.endereco.trim() || null,
      timeZone: salao.timeZone,
    })
  }

  async function salvarHorario() {
    await salvarSecao('horarios', { horarios: dias, feriados: estado.feriados })
  }

  async function salvarServicos() {
    const escolhidos = MODELOS[servicos.area].filter(
      (m) => servicos.marcados[m.nome] && !estado.servicos.some((s) => mesmoNome(s.nome, m.nome)),
    )
    for (const m of escolhidos) {
      if (lerPreco(servicos.precos[m.nome] ?? '') === null) throw new Error(`Confira o preço de ${m.nome}.`)
    }
    if (escolhidos.length === 0 && estado.servicos.length === 0) throw new Error('Escolha pelo menos um serviço ou toque em Fazer depois.')
    const criados: string[] = []
    for (const m of escolhidos) {
      const { id } = await criarServico({
        nome: m.nome,
        precoBase: lerPreco(servicos.precos[m.nome] ?? '')!,
        duracaoMinutos: m.duracaoMinutos,
        categoria: servicos.area,
      })
      criados.push(id)
    }
    // Régua do salão compartilhada (como no lab): liga os serviços novos e os que ainda não têm régua.
    const ligados = new Set(estado.reguas.flatMap((r) => [...r.servicos.map((s) => s.id), ...(r.tipoId ? [r.tipoId] : [])]))
    const semRegua = [...criados, ...estado.servicos.filter((s) => !ligados.has(s.id)).map((s) => s.id)]
    if (semRegua.length === 0) return
    const padrao = estado.reguas.find((r) => mesmoNome(r.nome, 'Padrão'))
    if (padrao) await vincularRegua(padrao.id, [...new Set([...padrao.servicos.map((s) => s.id), ...semRegua])])
    else await criarReguaPadrao(semRegua)
  }

  async function salvarEquipe() {
    const pendentes = linhas.filter((l) => !l.profissionalId && l.nome.trim())
    for (const l of pendentes) {
      if (!whatsappValido(l.whatsapp)) throw new Error(`WhatsApp de ${l.nome.trim()}: use DDD e número.`)
    }
    for (const p of estado.profissionais.filter(p=>!linhas.some(l=>l.profissionalId===p.id))) {
      if (selecoes[p.id]) await salvarHabilitacoes(p.id, selecoes[p.id])
    }
    for (const l of linhas) {
      if (l.profissionalId && l.selecaoAlterada) await salvarHabilitacoes(l.profissionalId, l.servicoIds)
    }
    for (const l of pendentes) {
      const { id } = await criarProfissional({ nome: l.nome.trim(), whatsapp: soDigitos(l.whatsapp) || null })
      setLinhas((atual) => atual.map((x) => (x.chave === l.chave ? { ...x, profissionalId: id } : x)))
      if (l.servicoIds.length) await salvarHabilitacoes(id,l.servicoIds)
    }
  }

  async function continuar() {
    setErro(null)
    setSalvando(true)
    try {
      await [salvarSalao, salvarHorario, salvarServicos, salvarEquipe][passo]?.()
      if (passo < 4 && (!estado.progresso.concluidos[passo] || falhaParcial.current === passo)) registrarEvento('onboarding_step_completed', { step: passo + 1 })
      falhaParcial.current = null
      await atualizar()
      setPasso((p) => Math.min(4, p + 1) as Passo)
    } catch (e) {
      setErro(e instanceof Error && !(e instanceof OnboardingApiError) && !('kind' in e) ? e.message : mensagemDeErro(e))
      // Parte pode ter sido gravada (ex.: 2 de 3 serviços): relê para a próxima tentativa não duplicar.
      if (passo < 4 && !estado.progresso.concluidos[passo]) falhaParcial.current = passo
      void atualizar()
    } finally {
      setSalvando(false)
    }
  }

  async function convidar(profissionalId: string, email: string) {
    const { conviteUrl } = await convidarProfissional(profissionalId, email)
    toast('Convite criado · vale 48 h. Envie o link pelo WhatsApp dela.')
    return conviteUrl
  }

  async function convidarNova(chave: number) {
    const l = linhas.find((x) => x.chave === chave)
    if (!l) return
    const mudar = (v: Partial<LinhaNova>) => setLinhas((atual) => atual.map((x) => (x.chave === chave ? { ...x, ...v } : x)))
    if (!l.nome.trim()) return mudar({ erro: 'Informe o nome.' })
    if (!whatsappValido(l.whatsapp)) return mudar({ erro: 'WhatsApp: use DDD e número.' })
    if (!EMAIL.test(l.email.trim())) return mudar({ erro: 'Informe o e-mail que ela vai usar para entrar.' })
    mudar({ enviando: true, erro: null })
    try {
      let id = l.profissionalId
      if (!id) {
        id = (await criarProfissional({ nome: l.nome.trim(), whatsapp: soDigitos(l.whatsapp) || null })).id
        mudar({ profissionalId: id })
      }
      const url = await convidar(id, l.email.trim())
      mudar({ conviteUrl: url, enviando: false })
    } catch (e) {
      mudar({ enviando: false, erro: mensagemDeErro(e) })
    }
  }

  async function convidarExistente(p: ProfissionalExistente) {
    const email = (emails[p.id] ?? '').trim()
    const mudar = (v: Partial<{ url: string | null; enviando: boolean; erro: string | null }>) =>
      setConvitesExistentes((atual) => ({ ...atual, [p.id]: { ...{ url: null, enviando: false, erro: null }, ...atual[p.id], ...v } }))
    if (!EMAIL.test(email)) return mudar({ erro: 'Informe o e-mail que ela vai usar para entrar.' })
    mudar({ enviando: true, erro: null })
    try {
      mudar({ url: await convidar(p.id, email), enviando: false })
    } catch (e) {
      mudar({ enviando: false, erro: mensagemDeErro(e) })
    }
  }

  function marcarPuladoNaSessao() {
    try {
      window.sessionStorage.setItem(`fechou:onboarding-pulado:${salonId}`, '1')
    } catch {
      // sessionStorage pode não estar disponível em ambientes restritos
    }
  }

  function irParaInicio() {
    if (!estado.completo) marcarPuladoNaSessao()
    // `completo` vem do servidor: descarta a leitura antiga para o Início não voltar para cá com dado velho.
    void queryClient.invalidateQueries({ queryKey: qk.inicio.onboarding(salonId) })
    router.replace('/')
  }

  function pularPorAgora() {
    marcarPuladoNaSessao()
    void queryClient.invalidateQueries({ queryKey: qk.inicio.onboarding(salonId) })
    router.replace('/')
  }

  const corpo = [
    <PassoSalao key="s" valor={salao} mudar={(v) => setSalao((a) => ({ ...a, ...v }))} />,
    <PassoHorario
      key="h"
      dias={dias}
      alternar={(dia) =>
        setDias((atual) =>
          atual.map((d) =>
            d.diaSemana !== dia ? d : d.abreMin === null ? { diaSemana: dia, ...horarioPadrao(dia) } : { diaSemana: dia, abreMin: null, fechaMin: null },
          ),
        )
      }
    />,
    <PassoServicos key="v" valor={servicos} mudar={setServicos} existentes={estado.servicos} />,
    <PassoEquipe
      key="e"
      servicosDisponiveis={estado.servicos}
      selecoes={selecoes}
      mudarSelecao={(id, ids) => setSelecoes(a => ({...a,[id]:ids}))}
      existentes={estado.profissionais.filter((p) => !linhas.some((l) => l.profissionalId === p.id))}
      emails={emails}
      mudarEmail={(id, email) => setEmails((a) => ({ ...a, [id]: email }))}
      convidarExistente={(p) => void convidarExistente(p)}
      convitesExistentes={convitesExistentes}
      linhas={linhas}
      mudarLinha={(chave, v) => setLinhas((atual) => atual.map((x) => (x.chave === chave ? { ...x, ...v } : x)))}
      convidarNova={(chave) => void convidarNova(chave)}
      adicionar={() => setLinhas((atual) => [...atual, linhaVazia(proximaChave.current++)])}
    />,
    <PassoLink key="l" slug={estado.salao.slug} completo={estado.completo} pendencias={estado.pendencias} servicos={estado.servicos} />,
  ][passo]

  return (
    <div data-slot="onboarding-gestora" className="flex min-h-dvh bg-background">
      <aside className="hidden w-[230px] flex-none flex-col gap-1 border-r border-hair bg-white/50 px-3.5 py-[18px] md:flex">
        <div className="mb-1 flex h-11 items-center gap-3 font-bold text-ink">
          <img
            src="/brand/fechou-logo-transparent.png"
            alt=""
            aria-hidden="true"
            className="size-10 shrink-0 object-contain"
          />
          Fechou
        </div>
        <p className="mx-1 mt-1 mb-4 text-meta text-ink-3">Vamos deixar seu salão pronto em 5 passos.</p>
        <nav aria-label="Passos do primeiro acesso" className="flex flex-col gap-1">
          {PASSOS.map((rotulo, k) => {
            const atual = k === passo
            const feito = k < passo
            return (
              <button
                key={rotulo}
                type="button"
                aria-current={atual ? 'step' : undefined}
                onClick={() => irPara(k as Passo)}
                className={cn(
                  'flex h-[42px] items-center gap-3 rounded-chip px-2.5 text-left text-body font-medium text-ink-2',
                  atual && 'bg-purple/14 font-semibold text-purple-ink',
                  focusRing,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid size-6 flex-none place-items-center rounded-full text-meta font-semibold ring-[1.5px] ring-inset ring-ink/12',
                    atual && 'bg-purple text-white ring-0',
                    feito && 'bg-green text-white ring-0',
                  )}
                >
                  {feito ? <CheckIcon className="size-3.5" strokeWidth={2.6} /> : k + 1}
                </span>
                {rotulo}
                {feito ? <span className="sr-only"> (feito)</span> : null}
              </button>
            )
          })}
        </nav>
        <div className="flex-1" />
        <p className="mx-1 text-meta text-ink-3">Tudo aqui dá para mudar depois.</p>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-4 pt-8 pb-5 sm:px-14 sm:pt-10">
          <div className="max-w-[648px]">
            <p className="mb-3 text-meta font-medium text-ink-3 md:hidden">
              Passo {passo + 1} de 5 · {PASSOS[passo]}
            </p>
            <div ref={tituloRef} tabIndex={-1} className="outline-none">
              {corpo}
            </div>
          </div>
        </div>
        <div className="border-t border-hair px-4 pt-3.5 pb-[22px] sm:px-14">
          {erro ? (
            <p role="alert" className="mb-3 rounded-chip bg-red-50 px-3.5 py-2.5 text-body-sm text-red-ink">
              {erro}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {passo > 0 ? (
                <button type="button" className={botoes.suave} onClick={() => irPara((passo - 1) as Passo)} disabled={salvando}>
                  Voltar
                </button>
              ) : null}
              {passo < 4 ? (
                <button
                  type="button"
                  onClick={pularPorAgora}
                  disabled={salvando}
                  className={cn(
                    'inline-flex h-11 items-center rounded-full px-3 text-body font-medium text-ink-2 underline-offset-2 hover:text-ink hover:underline disabled:opacity-50',
                    focusRing,
                  )}
                >
                  Pular por agora
                </button>
              ) : null}
            </div>
            <div className="flex gap-2">
              {passo < 4 ? (
                <>
                  <button type="button" className={botoes.linha} onClick={() => irPara((passo + 1) as Passo)} disabled={salvando}>
                    Fazer depois
                  </button>
                  <button type="button" className={botoes.roxo} onClick={() => void continuar()} disabled={salvando}>
                    {salvando ? <LoaderCircleIcon className="size-4 animate-spin" aria-hidden="true" /> : null}
                    Continuar
                  </button>
                </>
              ) : (
                <button type="button" className={botoes.roxo} onClick={irParaInicio}>
                  Ir para o Início
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

/** `/onboarding`: primeiro acesso da gestora (lab `onb-01` … `onb-05`). Retoma no passo que falta, lido do servidor. */
export function OnboardingGestora({ salonId }: { salonId: string }) {
  const consulta = useQuery({
    queryKey: ['onboarding', salonId, 'estado'],
    queryFn: ({ signal }) => carregarEstado(signal),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const recarregar = React.useCallback(async () => (await consulta.refetch()).data, [consulta])
  const estado = toReadState(consulta)
  return (
    <ReadStateView
      state={estado}
      onRetry={() => void consulta.refetch()}
      errorTitle="Não foi possível abrir o primeiro acesso"
      rows={4}
      className={estado.status === 'error' || estado.status === 'loading' || estado.status === 'idle' ? 'mx-auto mt-16 max-w-md px-4' : undefined}
    >
      {(dados) => <Assistente inicial={dados} salonId={salonId} recarregar={recarregar} />}
    </ReadStateView>
  )
}
