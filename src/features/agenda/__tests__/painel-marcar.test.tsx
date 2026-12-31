// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { corpoMe, definirTela, instalarRede, meDe, renderizar } from '../../../../tests/helpers/ui/apoio'
import { PainelMarcar } from '../screens/painel-marcar'

const catalogo = {
  servicos: [
    { id: 's-esc', nome: 'Escova', precoBase: 100, duracaoMinutos: 45, upsells: [{ id: 'u-hid', nome: 'Hidratação', preco: 35.5, duracaoMinutos: 20 }] },
  ],
}

beforeEach(() => definirTela(true))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Marcar horário: total', () => {
  it('mostra em reais o preço do serviço e soma o adicional escolhido', async () => {
    instalarRede({
      'GET /api/auth/me': { status: 200, body: corpoMe() },
      'GET /api/agenda/publica?slug=salao-teste': { status: 200, body: catalogo },
    })
    renderizar(
      <PainelMarcar
        open
        onClose={() => {}}
        me={meDe()}
        profissionais={[{ id: 'p-camila', nome: 'Camila Souza' }]}
        pedido={{ profissionalId: 'p-camila', data: '2026-11-16', hora: '14:00', servicoId: 's-esc' }}
        hoje="2026-11-16"
        agoraMin={11 * 60}
        modo="side"
      />,
    )
    expect(await screen.findByText('R$ 100,00')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Hidratação/ }))
    expect(screen.getByText('R$ 135,50')).toBeTruthy()
  })
})
