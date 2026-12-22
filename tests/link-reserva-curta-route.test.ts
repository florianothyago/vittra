import { beforeEach, describe, expect, it, vi } from 'vitest'

const destinoReservaCurta = vi.hoisted(() => vi.fn())
vi.mock('@/modules/agenda', () => ({ destinoReservaCurta }))

import { GET } from '@/app/r/[codigo]/route'

const abrir = (url: string) => GET(new Request(url), { params: Promise.resolve({ codigo: 'abc123' }) })

describe('GET /r/[codigo]', () => {
  beforeEach(() => destinoReservaCurta.mockReset())

  it('não expõe o endereço interno do servidor atrás do proxy', async () => {
    destinoReservaCurta.mockResolvedValue('/salao-exemplo/reagendar/r1?token=t1&c=abc123')
    const res = await abrir('https://0.0.0.0:3000/r/abc123')

    expect(destinoReservaCurta).toHaveBeenCalledWith('abc123')
    expect(res.status).toBe(302)
    const location = res.headers.get('Location')!
    expect(location).toBe('/salao-exemplo/reagendar/r1?token=t1&c=abc123')
    expect(new URL(location, 'https://salao.exemplo.com/r/abc123').origin).toBe('https://salao.exemplo.com')
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer')
  })
})
