import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { requiredAccess } from '@/lib/authz'
import { GET } from '@/app/api/fotos/[...caminho]/route'
import { DiscoFotos } from '../DiscoFotos'
import { obterArmazenamentoDeFotos } from '../obterArmazenamentoDeFotos'

vi.mock('@/lib/db', () => ({ db: {} }))

const caminho = 'salons/s1/servicos/srv1/686784f6-5533-41b7-9133-6bc804787a4a.webp'
const bytes = new Uint8Array([1, 2, 3])
let pasta: string
let storage: DiscoFotos

const pedir = (alvo: string, headers?: HeadersInit) => GET(
  new Request(`http://localhost/api/fotos/${alvo}`, { headers }),
  { params: Promise.resolve({ caminho: alvo.split('/') }) },
)

beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'fotos-'))
  storage = new DiscoFotos(pasta)
  vi.stubEnv('FECHOU_STORAGE_MODE', 'disco')
  vi.stubEnv('FECHOU_FOTOS_DIR', pasta)
})

afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(pasta, { recursive: true, force: true })
})

describe('DiscoFotos', () => {
  it('grava, lê e não sobrescreve nem deixa temporários', async () => {
    await storage.gravar(caminho, bytes)
    await expect(storage.gravar(caminho, new Uint8Array([9]))).rejects.toThrow('EEXIST')
    expect(new Uint8Array((await storage.ler(caminho))!)).toEqual(bytes)
    expect(await readdir(join(pasta, 'publicas/salons/s1/servicos/srv1'))).toEqual([caminho.split('/').at(-1)])
    expect(await storage.url(caminho)).toBe(`/api/fotos/${caminho}`)
  })

  it('move para a lixeira, restaura e aceita repetição', async () => {
    await storage.gravar(caminho, bytes)
    await storage.moverParaLixeira(caminho)
    await storage.moverParaLixeira(caminho)
    expect(await storage.ler(caminho)).toBeNull()
    await storage.restaurarDaLixeira(caminho)
    await storage.restaurarDaLixeira(caminho)
    expect(await storage.ler(caminho)).not.toBeNull()
  })

  it('falha ao mover uma foto que não existe em nenhum lugar', async () => {
    await expect(storage.moverParaLixeira(caminho)).rejects.toThrow('ENOENT')
    await expect(storage.restaurarDaLixeira(caminho)).rejects.toThrow('ENOENT')
  })

  it('apaga definitivamente e tolera arquivo ausente', async () => {
    await storage.gravar(caminho, bytes)
    await storage.moverParaLixeira(caminho)
    await storage.apagarDaLixeira(caminho)
    await storage.apagarDaLixeira(caminho)
    await storage.remover(caminho)
    await expect(storage.restaurarDaLixeira(caminho)).rejects.toThrow('ENOENT')
  })

  it.each([
    '', '../segredo.webp', '/etc/passwd', `../lixeira/${caminho}`,
    'salons/../servicos/srv1/686784f6-5533-41b7-9133-6bc804787a4a.webp',
    caminho.replace('.webp', '.txt'), `${caminho}\0`, `${caminho}\n`,
  ])('recusa caminho fora do padrão: %j', async invalido => {
    await writeFile(join(pasta, 'segredo.webp'), 'segredo')
    expect(await storage.ler(invalido)).toBeNull()
    expect(await storage.url(invalido)).toBeNull()
    await expect(storage.gravar(invalido, bytes)).rejects.toThrow('caminho de foto inválido')
    await expect(storage.remover(invalido)).rejects.toThrow('caminho de foto inválido')
  })

  it('exige pasta absoluta e é escolhido pela configuração', () => {
    expect(() => new DiscoFotos('fotos')).toThrow('caminho absoluto')
    expect(obterArmazenamentoDeFotos()).toBeInstanceOf(DiscoFotos)
  })
})

describe('GET /api/fotos', () => {
  it('serve a foto publicada e confirma o cache', async () => {
    await storage.gravar(caminho, bytes)
    const resposta = await pedir(caminho)
    expect(resposta.status).toBe(200)
    expect(resposta.headers.get('content-type')).toBe('image/webp')
    expect(resposta.headers.get('cache-control')).toBe('no-cache')
    expect(new Uint8Array(await resposta.arrayBuffer())).toEqual(bytes)
    expect((await pedir(caminho, { 'if-none-match': resposta.headers.get('etag')! })).status).toBe(304)
  })

  it('deixa de servir a foto removida, mesmo para quem tem cache', async () => {
    await storage.gravar(caminho, bytes)
    const etag = (await pedir(caminho)).headers.get('etag')!
    await storage.moverParaLixeira(caminho)
    expect((await pedir(caminho, { 'if-none-match': etag })).status).toBe(404)
  })

  it('responde 404 com as fotos desligadas', async () => {
    await storage.gravar(caminho, bytes)
    vi.stubEnv('FECHOU_STORAGE_MODE', 'disabled')
    expect((await pedir(caminho)).status).toBe(404)
  })

  it('libera só a leitura das fotos publicadas', () => {
    expect(requiredAccess(`/api/fotos/${caminho}`, 'GET')).toBe('public')
    expect(requiredAccess(`/api/fotos/${caminho}`, 'DELETE')).toBe('deny')
    expect(requiredAccess('/api/fotos/lixeira/x.webp', 'GET')).toBe('deny')
  })
})
