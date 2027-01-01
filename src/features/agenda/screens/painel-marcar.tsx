'use client'

import * as React from 'react'
import { CalendarDaysIcon, Loader2Icon } from 'lucide-react'
import { toast } from 'sonner'

import { Pill, PillGroup, ReadStateView, Sheet3, SidePanel, formatBRL } from '@/components/v3'
import { focusRing } from '@/components/v3/focus'
import { Avatar } from '@/components/v3/avatar'
import { registrarEvento } from '@/features/shared/analytics/posthog'
import { dataCurta, primeiroNome } from '@/features/shared/formato'
import type { ShellMe } from '@/features/shell'
import { cn } from '@/lib/utils'
import { duracaoCurta, hm, paraMinutos } from '../model/agenda-model'
import { ClientePicker, clienteCompleto, type ClienteEscolhido } from './cliente-picker'
import { explicarRecusa, registrarChegada, useComandoCriar } from '../hooks/comandos-balcao'
import { QuandoPicker, type EscolhaDeHorario } from './quando-picker'
import { useCatalogoParaMarcar, useSessaoDaAgenda } from '../hooks/use-agenda-dados'

export interface ProfissionalRef {
  id: string
  nome: string
}

export interface PedidoDeMarcar {
  profissionalId: string | null
  data: string
  hora: string | null
  servicoId?: string | null
  /** Minutos livres da faixa clicada: serviço mais longo aparece como "não cabe". */
  faixaMin?: number | null
  /** "Chegou sem horário": depois de marcar, registra a chegada. */
  chegouAgora?: boolean
  rotulo?: string
}

export interface PainelMarcarProps {
  open: boolean
  onClose: () => void
  me: ShellMe
  /** Quem pode receber a marcação. Profissional: só ela mesma (o servidor também confere, BR-AGE-012). */
  profissionais: readonly ProfissionalRef[]
  pedido: PedidoDeMarcar | null
  hoje: string
  agoraMin: number | null
  /** `side` = painel lateral do computador; `sheet` = folha de baixo do celular. */
  modo: 'side' | 'sheet'
}

const rotuloSecao = 'mt-5 mb-2 px-0.5 text-body-sm font-medium text-ink-2'

function Corpo({ me, profissionais, pedido, hoje, agoraMin, onClose }: Omit<PainelMarcarProps, 'open' | 'modo'> & { pedido: PedidoDeMarcar }) {
  const sessao = useSessaoDaAgenda()
  const slug = sessao.data?.slug ?? null
  const catalogo = useCatalogoParaMarcar(me.salonId, slug, true)
  const scope = React.useMemo(() => ({ salonId: me.salonId, userId: me.id }), [me.salonId, me.id])

  const [cliente, setCliente] = React.useState<ClienteEscolhido | null>(null)
  const [profId, setProfId] = React.useState<string | null>(pedido.profissionalId ?? profissionais[0]?.id ?? null)
  const [servicoId, setServicoId] = React.useState<string | null>(pedido.servicoId ?? null)
  const [extras, setExtras] = React.useState<string[]>([])
  const [quando, setQuando] = React.useState<EscolhaDeHorario>({ data: pedido.data, hora: pedido.hora })
  const [escolherOutro, setEscolherOutro] = React.useState(false)

  const comando = useComandoCriar(scope, async (recibo) => {
    registrarEvento('appointment_created', { additional_count: extras.length, scheduled_for_today: quando.data === hoje, marked_arrived: Boolean(pedido.chegouAgora) })
    if (pedido.chegouAgora) {
      const ok = await registrarChegada(recibo.id)
      toast(ok ? 'Marcada e já na espera.' : 'Marcada, mas a chegada não foi registrada. Abra o atendimento e toque em Chegou.')
    } else {
      toast(`Horário marcado${recibo.cliente ? ` para ${primeiroNome(recibo.cliente)}` : ''}.`)
    }
    onClose()
  })

  const servico = catalogo.consulta.data?.servicos.find((s) => s.id === servicoId) ?? null
  const duracao = servico ? servico.duracaoMinutos + (servico.upsells ?? []).filter((u) => extras.includes(u.id)).reduce((t, u) => t + u.duracaoMinutos, 0) : null
  const totalReais = servico ? servico.precoBase + (servico.upsells ?? []).filter((u) => extras.includes(u.id)).reduce((t, u) => t + u.preco, 0) : null
  const pronto = clienteCompleto(cliente) && !!profId && !!servicoId && !!quando.hora
  const enviando = comando.status === 'sending'
  const recusa = comando.status === 'rejected' ? comando.error : null

  const marcar = React.useCallback(() => {
    if (!pronto || !cliente || !profId || !servicoId || !quando.hora) return
    void comando.execute({
      profissionalId: profId,
      servicoId,
      dataHora: `${quando.data}T${quando.hora}:00`,
      ...(cliente.tipo === 'existente' ? { clienteId: cliente.cliente.id } : { clienteNovo: { nome: cliente.nome.trim(), telefone: cliente.telefone.trim() } }),
      ...(extras.length > 0 ? { upsellIds: extras } : {}),
    })
  }, [pronto, cliente, profId, servicoId, quando, extras, comando])

  const unica = profissionais.length <= 1
  return (
    <div data-slot="painel-marcar" className="pb-4">
      <div className="flex items-baseline justify-between px-0.5 text-body-sm font-medium text-ink-2">
        <span>Cliente</span>
        {me.papel === 'profissional' ? <span className="text-meta text-ink-3">recentes</span> : null}
      </div>
      <div className="mt-2">
        <ClientePicker salaoId={me.salonId} papel={me.papel} valor={cliente} onChange={setCliente} />
      </div>

      {unica ? null : (
        <>
          <div className={rotuloSecao}>Com quem</div>
          <PillGroup label="Com quem">
            {profissionais.map((p) => (
              <Pill key={p.id} pressed={p.id === profId} icon={<Avatar nome={p.nome} tamanho={26} />} onClick={() => { setProfId(p.id); setQuando((q) => ({ ...q, hora: null })) }}>
                {primeiroNome(p.nome)}
              </Pill>
            ))}
          </PillGroup>
        </>
      )}

      <div className={rotuloSecao}>Serviço</div>
      <ReadStateView state={slug === null && sessao.isSuccess ? { status: 'error', error: new Error('sem slug') } : catalogo.estado} onRetry={() => void catalogo.consulta.refetch()} errorTitle="Não foi possível carregar os serviços" rows={2}>
        {(c) => (
          <PillGroup label="Serviço">
            {c.servicos.map((s) => {
              const naoCabe = pedido.faixaMin != null && s.duracaoMinutos > pedido.faixaMin
              const detalhe = me.papel === 'profissional' ? formatBRL(s.precoBase).replace(',00', '') : duracaoCurta(s.duracaoMinutos)
              return (
                <Pill key={s.id} pressed={s.id === servicoId} disabled={naoCabe} onClick={() => { setServicoId(s.id); setExtras([]); setQuando((q) => ({ ...q, hora: pedido.hora && pedido.faixaMin != null ? pedido.hora : null })) }}>
                  {s.nome} · {detalhe}
                  {naoCabe ? ' · não cabe' : ''}
                </Pill>
              )
            })}
          </PillGroup>
        )}
      </ReadStateView>

      {servico && (servico.upsells?.length ?? 0) > 0 ? (
        <>
          <div className={rotuloSecao}>Adicionais</div>
          <PillGroup label="Adicionais">
            {(servico.upsells ?? []).map((u) => (
              <Pill key={u.id} pressed={extras.includes(u.id)} onClick={() => setExtras((e) => (e.includes(u.id) ? e.filter((x) => x !== u.id) : [...e, u.id]))}>
                {u.nome} · +{u.duracaoMinutos} min
              </Pill>
            ))}
          </PillGroup>
        </>
      ) : null}

      <div className={rotuloSecao}>Quando</div>
      {!escolherOutro && pedido.hora && quando.hora ? (
        <div className="flex items-center gap-3 rounded-card bg-white/90 p-3.5 shadow-lift ring-1 ring-inset ring-ink/7">
          <span className="grid size-9 shrink-0 place-items-center rounded-chip bg-purple-50 text-purple-ink">
            <CalendarDaysIcon className="size-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <b className="block text-button font-semibold text-ink">
              {quando.data === hoje ? 'Hoje' : dataCurta(quando.data)} · {quando.hora}
              {duracao ? `–${hm(paraMinutos(quando.hora) + duracao)}` : ''}
            </b>
            <span className="block text-meta text-ink-3">
              com {profissionais.find((p) => p.id === profId)?.nome ?? 'Profissional'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setEscolherOutro(true)}
            className="text-body-sm font-semibold text-purple-ink hover:underline"
          >
            Outro dia ou horário
          </button>
        </div>
      ) : (
        <QuandoPicker salaoId={me.salonId} slug={slug} profissionalId={profId} duracaoMin={duracao} hoje={hoje} agoraMin={agoraMin} valor={quando} onChange={setQuando} />
      )}

      {recusa ? (
        <p role="alert" className="mt-4 rounded-tile bg-red-50 p-3 text-body-sm text-red-ink">
          {explicarRecusa(recusa, 'marcar')}
        </p>
      ) : null}

      <div className="sticky bottom-0 mt-6 flex items-center justify-between gap-3 rounded-panel bg-white/95 p-3 shadow-lift ring-1 ring-inset ring-ink/7 backdrop-blur">
        <div className="shrink-0 pl-2">
          <small className="block text-caption text-ink-3">{servico ? servico.nome : 'Total'}</small>
          <span className="text-[20px] font-semibold text-ink tabular-nums">
            {totalReais !== null ? formatBRL(totalReais) : '—'}
          </span>
        </div>
        <button
          type="button"
          disabled={!pronto || enviando}
          aria-busy={enviando}
          onClick={comando.status === 'uncertain' ? () => void comando.retry() : marcar}
          className={cn(
            'inline-flex h-[44px] items-center justify-center gap-2 rounded-full bg-action-coral px-6 text-title-sm font-semibold text-white shadow-lift hover:bg-action-coral-h disabled:opacity-50 transition',
            focusRing
          )}
        >
          {enviando ? <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
          {comando.status === 'uncertain' ? 'Tentar de novo' : quando.hora ? `Marcar · ${quando.hora}` : 'Escolha o horário'}
        </button>
      </div>
    </div>
  )
}

/** Marcar horário (lab `desk-07`, `pro-06`): cliente, com quem, serviço, quando. Um só corpo para computador e celular. */
export function PainelMarcar({ open, onClose, modo, pedido, ...resto }: PainelMarcarProps) {
  const chave = pedido ? `${pedido.profissionalId}|${pedido.data}|${pedido.hora}|${pedido.servicoId ?? ''}|${pedido.chegouAgora ? 1 : 0}` : 'fechado'
  const corpo = pedido ? <Corpo key={chave} {...resto} pedido={pedido} onClose={onClose} /> : null
  const descricao = pedido?.rotulo ?? (resto.me.papel === 'profissional' ? 'Na sua agenda' : pedido?.hora ? `encaixe às ${pedido.hora}` : undefined)
  if (modo === 'sheet') {
    return (
      <Sheet3 open={open} onOpenChange={(a) => !a && onClose()} title="Marcar horário" description={descricao}>
        {corpo}
      </Sheet3>
    )
  }
  return (
    <SidePanel open={open} onOpenChange={(a) => !a && onClose()} title="Marcar horário" description={descricao}>
      {corpo}
    </SidePanel>
  )
}
