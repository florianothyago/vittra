import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { parseEnv } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/health/route'

const mockQueryRaw = vi.fn()

vi.mock('@/lib/db', () => ({
  db: {
    $queryRaw: (...args: unknown[]) => mockQueryRaw(...args),
  },
}))

describe('GET /api/health', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('FECHOU_STORAGE_MODE', undefined)
  })
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

  it.each([
    [undefined, undefined, 'SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY'],
    [undefined, 'key', 'SUPABASE_URL'],
    ['https://example.com', undefined, 'SUPABASE_SERVICE_ROLE_KEY'],
    ['ftp://example.com', 'key', 'SUPABASE_URL'],
    ['https://example.com', '   ', 'SUPABASE_SERVICE_ROLE_KEY'],
  ])('produção rejeita configuração ausente', async (url, key, motivo) => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SUPABASE_URL', url)
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', key)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockQueryRaw.mockResolvedValue([])
    const response = await GET()
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ status: 'degraded', database: 'ok', storage: 'error' })
    expect(log).toHaveBeenCalledWith(expect.stringContaining(motivo))
  })

  it('staging desabilita fotos explicitamente e dispensa as credenciais do Supabase', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('FECHOU_STORAGE_MODE', 'disabled')
    vi.stubEnv('APP_URL', undefined)
    vi.stubEnv('SUPABASE_URL', undefined)
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', undefined)
    mockQueryRaw.mockResolvedValue([])

    const response = await GET()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok', database: 'ok', storage: 'disabled' })
  })

  it.each([
    [tmpdir(), 200],
    ['/pasta-que-nao-existe', 503],
    ['relativa/fotos', 503],
    [undefined, 503],
  ])('fotos em disco exigem uma pasta gravável: %s', async (pasta, status) => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('FECHOU_STORAGE_MODE', 'disco')
    vi.stubEnv('FECHOU_FOTOS_DIR', pasta)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockQueryRaw.mockResolvedValue([])

    expect((await GET()).status).toBe(status)
  })

  it('recusa modo de storage desconhecido em produção', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('FECHOU_STORAGE_MODE', 'desabled')
    vi.stubEnv('SUPABASE_URL', 'https://example.com')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-key')
    mockQueryRaw.mockResolvedValue([])
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect((await GET()).status).toBe(503)
  })

  it('permite usar o exemplo de ambiente em desenvolvimento sem configurar Supabase', async () => {
    const exemplo = parseEnv(readFileSync(new URL('../.env.example', import.meta.url), 'utf8'))
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('VITEST', undefined)
    for (const key of ['FECHOU_STORAGE_MODE', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) {
      vi.stubEnv(key, exemplo[key])
    }
    mockQueryRaw.mockResolvedValue([])
    const response = await GET()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok', database: 'ok' })
  })

  it('desenvolvimento sem configuração responde ok', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('SUPABASE_URL', undefined)
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', undefined)
    mockQueryRaw.mockResolvedValue([])
    expect((await GET()).status).toBe(200)
  })

  it('produção com configuração responde ok', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SUPABASE_URL', 'https://example.com')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-key')
    mockQueryRaw.mockResolvedValue([])
    expect((await GET()).status).toBe(200)
  })

  it('retorna ok quando o banco responde', async () => {
    mockQueryRaw.mockResolvedValue([{ '?column?': 1 }])

    const response = await GET()

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok', database: 'ok' })
  })

  it('retorna degraded quando o banco esta indisponivel', async () => {
    mockQueryRaw.mockRejectedValue(new Error('database unavailable'))

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ status: 'degraded', database: 'error' })
  })
})
