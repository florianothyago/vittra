import { lerConfiguracaoStorageFotos } from '@/shared/config/runtime'
import { DomainError } from '@/shared/errors/domain-errors'
import type { ArmazenamentoDeFotos } from '../application/ports/ArmazenamentoDeFotos'
import { fotosMemoria } from './ArmazenamentoFotosMemoria'
import { DiscoFotos } from './DiscoFotos'
import { SupabaseStorageFotos } from './SupabaseStorageFotos'

type LeituraDeFotos = Pick<ArmazenamentoDeFotos, 'url'>
const semFotos: LeituraDeFotos = { url: async () => null }

export function obterArmazenamentoDeFotos(): ArmazenamentoDeFotos
export function obterArmazenamentoDeFotos(uso: 'leitura'): LeituraDeFotos
export function obterArmazenamentoDeFotos(uso?: 'leitura'): LeituraDeFotos {
  const config = lerConfiguracaoStorageFotos()
  switch (config.modo) {
    case 'disco':
      return new DiscoFotos(config.pasta)
    case 'supabase':
      return new SupabaseStorageFotos(config)
    case 'memoria':
      return fotosMemoria
    case 'disabled':
      if (uso === 'leitura') return semFotos
      throw new DomainError('Fotos desabilitadas neste ambiente', 'STORAGE_FOTOS_DESABILITADO', 503)
    case 'invalido':
      throw new DomainError('Armazenamento de fotos indisponível', 'STORAGE_FOTOS_NAO_CONFIGURADO', 503)
  }
}

/** Só o modo disco serve fotos pelo app. Nos outros, a URL aponta para fora ou não existe. */
export async function lerFotoEmDisco(caminho: string): Promise<Uint8Array | null> {
  const config = lerConfiguracaoStorageFotos()
  return config.modo === 'disco' ? new DiscoFotos(config.pasta).ler(caminho) : null
}
