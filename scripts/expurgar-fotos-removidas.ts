import { db } from '../src/lib/db'
import { expurgarFotosRemovidas } from '../src/modules/catalogo/infrastructure/expurgarFotosRemovidas'
import { obterArmazenamentoDeFotos } from '../src/modules/catalogo/infrastructure/obterArmazenamentoDeFotos'
import { lerConfiguracaoStorageFotos } from '../src/shared/config/runtime'
import { sairJob } from './operational-job'

await sairJob('expurgo_fotos', async signal => {
  const { modo } = lerConfiguracaoStorageFotos()
  // Sem armazenamento real, o expurgo apagaria os registros e deixaria os arquivos.
  if (!process.env.DATABASE_URL || (modo !== 'disco' && modo !== 'supabase')) {
    return { falhas: 1, motivo: 'configuration_missing', apagadas: 0 }
  }
  return expurgarFotosRemovidas(obterArmazenamentoDeFotos(), new Date(), { signal })
}, () => db.$disconnect())
