import { randomUUID } from 'node:crypto'
import { access, link, mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import type { ArmazenamentoDeFotos } from '../application/ports/ArmazenamentoDeFotos'

const CAMINHO_FOTO = /^salons\/[A-Za-z0-9_-]+\/servicos\/[A-Za-z0-9_-]+\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp$/

export const ROTA_FOTOS = '/api/fotos'

function semArquivo(error: unknown) {
  return (error as NodeJS.ErrnoException)?.code === 'ENOENT'
}

/** Guarda as fotos em uma pasta persistente do servidor. A lixeira nunca é servida. */
export class DiscoFotos implements ArmazenamentoDeFotos {
  constructor(private readonly pasta: string) {
    if (!isAbsolute(pasta)) throw new Error('DiscoFotos: a pasta deve ser um caminho absoluto')
  }

  async gravar(caminho: string, bytes: Uint8Array): Promise<void> {
    const destino = this.publica(caminho)
    const temporario = join(dirname(destino), `.${randomUUID()}.tmp`)
    await mkdir(dirname(destino), { recursive: true })
    try {
      const arquivo = await open(temporario, 'wx', 0o640)
      try {
        await arquivo.writeFile(bytes)
        await arquivo.sync()
      } finally {
        await arquivo.close()
      }
      // O arquivo só aparece completo, e uma foto existente nunca é sobrescrita.
      await link(temporario, destino)
    } finally {
      await rm(temporario, { force: true })
    }
  }

  async url(caminho: string): Promise<string | null> {
    return CAMINHO_FOTO.test(caminho) ? `${ROTA_FOTOS}/${caminho}` : null
  }

  async ler(caminho: string): Promise<Uint8Array | null> {
    if (!CAMINHO_FOTO.test(caminho)) return null
    try {
      return await readFile(this.publica(caminho))
    } catch (error) {
      if (semArquivo(error)) return null
      throw error
    }
  }

  async remover(caminho: string): Promise<void> {
    await rm(this.publica(caminho), { force: true })
  }

  async moverParaLixeira(caminho: string): Promise<void> {
    await this.mover(this.publica(caminho), this.lixeira(caminho))
  }

  async restaurarDaLixeira(caminho: string): Promise<void> {
    await this.mover(this.lixeira(caminho), this.publica(caminho))
  }

  async apagarDaLixeira(caminho: string): Promise<void> {
    await rm(this.lixeira(caminho), { force: true })
  }

  private async mover(origem: string, destino: string) {
    await mkdir(dirname(destino), { recursive: true })
    try {
      await rename(origem, destino)
    } catch (error) {
      if (!semArquivo(error)) throw error
      // Uma tentativa anterior pode ter movido o arquivo antes de o banco confirmar.
      await access(destino)
    }
  }

  private publica(caminho: string) {
    return this.resolver('publicas', caminho)
  }

  private lixeira(caminho: string) {
    return this.resolver('lixeira', caminho)
  }

  private resolver(area: string, caminho: string) {
    if (!CAMINHO_FOTO.test(caminho)) throw new Error('DiscoFotos: caminho de foto inválido')
    return join(this.pasta, area, caminho)
  }
}
