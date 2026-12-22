import type { ClienteLinha } from '../api/clientes-client'

export type FiltroClientes = 'todas' | 'chamar' | 'breve' | 'bday' | 'novas'

export const FILTROS_CLIENTES = [
  { id: 'todas', label: 'Todas' },
  { id: 'chamar', label: 'Para chamar' },
  { id: 'breve', label: 'Voltam em breve' },
  { id: 'bday', label: 'Aniversário' },
  { id: 'novas', label: 'Novas' },
] as const

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

export function formatarReais(valor: number): string {
  return REAIS.format(valor)
}

export function formatarTelefone(tel: string): string {
  const d = tel.replace(/\D/g, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return tel || 'sem WhatsApp'
}

export function formatarUltimaVisita(iso: string | null): string {
  if (!iso) return 'nunca veio'
  const partes = iso.split('-')
  if (partes.length !== 3) return iso
  const data = new Date(Date.UTC(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2])))
  const agora = new Date()
  const hoje = new Date(Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate()))
  const diffDias = Math.round((hoje.getTime() - data.getTime()) / (1000 * 60 * 60 * 24))
  if (diffDias === 0) return 'hoje'
  if (diffDias === 1) return 'ontem'
  if (diffDias > 1) return `há ${diffDias} dias`
  return iso
}

/** A última visita foi na data de hoje (a mesma regra do rótulo "hoje"). */
export function visitouHoje(iso: string | null): boolean {
  return iso !== null && formatarUltimaVisita(iso) === 'hoje'
}

/** Mesma regra do contador da tela e do público `aniversariantes_mes` das campanhas. */
export function isAniversarianteDoMes(aniversario: { dia: number; mes: number } | null, hoje = new Date()): boolean {
  return aniversario !== null && aniversario.mes === hoje.getMonth() + 1
}

export function filtrarClientes(
  clientes: readonly ClienteLinha[],
  filtro: FiltroClientes,
  busca: string,
  hoje = new Date(),
): ClienteLinha[] {
  const q = busca.trim().toLowerCase()
  const digitos = busca.replace(/\D/g, '')

  return clientes.filter((c) => {
    // Filtro por texto
    if (q) {
      const matchNome = c.nome.toLowerCase().includes(q)
      const matchTel = digitos.length > 0 && c.telefone.replace(/\D/g, '').includes(digitos)
      if (!matchNome && !matchTel) return false
    }

    // Filtro por categoria
    switch (filtro) {
      case 'chamar':
        return c.ritmo === 'passou'
      case 'breve':
        return c.ritmo === 'perto'
      case 'bday':
        return isAniversarianteDoMes(c.aniversario, hoje)
      case 'novas':
        return c.ritmo === 'novo' || c.visitas <= 1
      case 'todas':
      default:
        return true
    }
  })
}

/** Potencial estimado de receita (R$) caso clientes em atraso (`passou`) retornem ao ciclo. */
export function calcularPotencialRetorno(clientes: readonly ClienteLinha[]): number {
  const soma = clientes.reduce((acc, c) => {
    if (c.ritmo !== 'passou' || c.visitas <= 0 || !c.totalGasto || c.totalGasto <= 0) return acc
    return acc + c.totalGasto / c.visitas
  }, 0)
  return Math.round(soma * 100) / 100
}
