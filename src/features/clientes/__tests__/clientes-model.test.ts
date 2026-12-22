import { describe, it, expect } from 'vitest'
import {
  calcularPotencialRetorno,
  filtrarClientes,
  formatarTelefone,
  formatarUltimaVisita,
  isAniversarianteDoMes,
} from '../model/clientes-model'
import type { ClienteLinha } from '../api/clientes-client'

describe('clientes-model (regras do lab v3)', () => {
  const listaExemplo: ClienteLinha[] = [
    {
      id: 'c1',
      nome: 'Renata Costa',
      telefone: '47984509921',
      ultimaVisita: '2026-08-30',
      visitas: 7,
      ritmo: 'passou',
      cicloDias: 35,
      faltasRecentes: 0,
      aniversario: { dia: 14, mes: 3 },
      totalGasto: 1890,
    },
    {
      id: 'c2',
      nome: 'Bianca Rocha',
      telefone: '47996013348',
      ultimaVisita: '2026-09-02',
      visitas: 4,
      ritmo: 'passou',
      cicloDias: 40,
      faltasRecentes: 0,
      aniversario: { dia: 2, mes: 7 },
      totalGasto: 410,
    },
    {
      id: 'c3',
      nome: 'Helena Dias',
      telefone: '47997021187',
      ultimaVisita: '2026-09-06',
      visitas: 6,
      ritmo: 'perto',
      cicloDias: 48,
      faltasRecentes: 0,
      aniversario: { dia: 21, mes: 1 },
      totalGasto: 520,
    },
    {
      id: 'c4',
      nome: 'Fernanda Lima',
      telefone: '47991887713',
      ultimaVisita: '2026-08-26',
      visitas: 1,
      ritmo: 'novo',
      cicloDias: 60,
      faltasRecentes: 1,
      aniversario: null,
      totalGasto: 80,
    },
  ]

  it('formata telefones com máscara brasileira ou sem WhatsApp', () => {
    expect(formatarTelefone('47984509921')).toBe('(47) 98450-9921')
    expect(formatarTelefone('')).toBe('sem WhatsApp')
  })

  it('formata última visita de forma humanizada', () => {
    expect(formatarUltimaVisita(null)).toBe('nunca veio')
  })

  it('filtra clientes por ritmo "chamar" (passou)', () => {
    const res = filtrarClientes(listaExemplo, 'chamar', '')
    expect(res).toHaveLength(2)
    expect(res.map((c) => c.nome)).toEqual(['Renata Costa', 'Bianca Rocha'])
  })

  it('filtra clientes por ritmo "breve" (perto)', () => {
    const res = filtrarClientes(listaExemplo, 'breve', '')
    expect(res).toHaveLength(1)
    expect(res[0].nome).toBe('Helena Dias')
  })

  it('filtra clientes por novas', () => {
    const res = filtrarClientes(listaExemplo, 'novas', '')
    expect(res).toHaveLength(1)
    expect(res[0].nome).toBe('Fernanda Lima')
  })

  it('filtra aniversariantes do mês inteiro, inclusive datas que já passaram', () => {
    const hoje = new Date(2026, 6, 20)
    expect(filtrarClientes(listaExemplo, 'bday', '', hoje).map((c) => c.nome)).toEqual(['Bianca Rocha'])
    expect(isAniversarianteDoMes({ dia: 31, mes: 7 }, hoje)).toBe(true)
    expect(isAniversarianteDoMes({ dia: 1, mes: 8 }, hoje)).toBe(false)
    expect(isAniversarianteDoMes(null, hoje)).toBe(false)
  })

  it('filtra por busca textual (nome ou digitos do telefone)', () => {
    const porNome = filtrarClientes(listaExemplo, 'todas', 'helena')
    expect(porNome).toHaveLength(1)
    expect(porNome[0].nome).toBe('Helena Dias')

    const porTel = filtrarClientes(listaExemplo, 'todas', '98450')
    expect(porTel).toHaveLength(1)
    expect(porTel[0].nome).toBe('Renata Costa')
  })

  it('calcula potencial estimado de retorno em R$ para clientes atrasadas (ritmo passou)', () => {
    expect(calcularPotencialRetorno([])).toBe(0)
    expect(calcularPotencialRetorno(listaExemplo)).toBe(372.5)
    expect(
      calcularPotencialRetorno([
        { ...listaExemplo[0], visitas: 0, totalGasto: 100 },
        { ...listaExemplo[1], totalGasto: undefined },
      ]),
    ).toBe(0)
  })
})
