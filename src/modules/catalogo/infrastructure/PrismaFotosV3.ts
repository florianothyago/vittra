import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { db } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors/domain-errors'
import { withSerializableTx } from '@/shared/serializable-retry/with-serializable-tx'
import type { TenantRequestContext } from '@/shared/http/tenant-context'
import { proximaOrdem, validarOrdemFotos, validarEnvioFoto } from '../application/fotos'
import { obterArmazenamentoDeFotos } from './obterArmazenamentoDeFotos'
import type { ArmazenamentoDeFotos } from '../application/ports/ArmazenamentoDeFotos'
import type { Prisma } from '@prisma/client'

async function autorizar(tx:Prisma.TransactionClient,ctx:TenantRequestContext,servicoId:string) {
 const user=await tx.usuario.findUnique({where:{id:ctx.userId,salonId:ctx.salonId},select:{papel:true,profissionalId:true}})
 if(!user || user.papel!=='gestor' || user.profissionalId!==null) throw new ForbiddenError()
 const servico=await tx.servico.findFirst({where:{id:servicoId,salonId:ctx.salonId,ativo:true},select:{id:true}})
 if(!servico) throw new NotFoundError('Serviço não encontrado')
}
export async function adicionarFoto(
  ctx: TenantRequestContext,
  servicoId: string,
  autorizacao: unknown,
  bytes: Uint8Array,
  storage: ArmazenamentoDeFotos = obterArmazenamentoDeFotos(),
) {
  validarEnvioFoto(autorizacao, bytes)
  let foto: Buffer
  try {
    foto = await sharp(bytes, { limitInputPixels: 40000000 })
      .rotate().resize(1280, 1600, { fit: 'cover' }).webp().toBuffer()
  } catch {
    throw new ValidationError('Imagem inválida')
  }

  const caminho = `salons/${ctx.salonId}/servicos/${servicoId}/${randomUUID()}.webp`
  let envioIniciado = false
  let gravada = false
  let item: { id: string; ordem: number }
  try {
    item = await withSerializableTx(db, async tx => {
      await autorizar(tx, ctx, servicoId)
      const ordem = await ordemDisponivel(tx, ctx.salonId, servicoId)
      const criada = await tx.servicoFoto.create({
        data: { salonId: ctx.salonId, servicoId, caminho, ordem, autorizacaoDeclaradaPor: ctx.userId, autorizacaoEm: new Date() },
        select: { id: true, ordem: true },
      })
      if (!gravada) {
        envioIniciado = true
        await storage.gravar(caminho, foto)
        gravada = true
      }
      return criada
    })
  } catch (error) {
    if (envioIniciado) await compensarFoto('envio', () => storage.remover(caminho))
    throw error
  }
  return { ...item, url: await storage.url(caminho) }
}

async function ordemDisponivel(tx: Prisma.TransactionClient, salonId: string, servicoId: string) {
  const ativas = await tx.servicoFoto.findMany({
    where: { salonId, servicoId, removidaEm: null },
    select: { ordem: true },
  })
  return proximaOrdem(ativas.map(foto => foto.ordem))
}

async function localizarFoto(tx: Prisma.TransactionClient, ctx: TenantRequestContext, servicoId: string, fotoId: string) {
  await autorizar(tx, ctx, servicoId)
  const foto = await tx.servicoFoto.findUnique({
    where: { id: fotoId },
    select: { id: true, salonId: true, servicoId: true, removidaEm: true, caminho: true, ordem: true },
  })
  if (!foto) throw new NotFoundError('Foto não encontrada')
  if (foto.salonId !== ctx.salonId) throw new ForbiddenError()
  if (foto.servicoId !== servicoId) throw new NotFoundError('Foto não encontrada')
  return foto
}

export const ORDEM_EXPURGO_FOTO = 0
export const RETENCAO_FOTOS_MS = 30 * 24 * 60 * 60 * 1000

type FotoPendente = { id: string; salonId: string; caminho: string; ordem: number; removidaEm: Date }

// Na linha removida, -1..-3 indicam remoção pendente e -4..-6 indicam restauração pendente.
// O valor também preserva a posição anterior. A reordenação só usa negativos em uma
// transação de fotos ativas, sem persistir esses valores.
const TOTAL_POSICOES = 3

async function compensarFoto(operacao: string, compensacao: () => Promise<unknown>) {
  try {
    await compensacao()
  } catch {
    console.error(`Falha ao compensar ${operacao} de foto de serviço`)
  }
}

async function concluirMovimentacao(
  foto: FotoPendente,
  mover: () => Promise<void>,
  finalizar: (tx: Prisma.TransactionClient) => Promise<{ ordem: number; removidaEm?: null }>,
) {
  return withSerializableTx(db, async tx => {
    // Bloqueia só a movimentação correspondente ao estado gravado antes do I/O.
    const bloqueada = await tx.servicoFoto.updateMany({
      where: { id: foto.id, salonId: foto.salonId, removidaEm: foto.removidaEm, ordem: foto.ordem },
      data: { ordem: foto.ordem },
    })
    if (!bloqueada.count) return false
    const data = await finalizar(tx)
    await mover()
    await tx.servicoFoto.update({ where: { id: foto.id }, data })
    return true
  })
}

export function reconciliarFotoNaLixeira(foto: FotoPendente, storage: ArmazenamentoDeFotos) {
  const ordem = foto.ordem < -TOTAL_POSICOES ? -foto.ordem - TOTAL_POSICOES : -foto.ordem
  return concluirMovimentacao(foto, () => storage.moverParaLixeira(foto.caminho), async () => ({ ordem }))
}

export async function removerFoto(
  ctx: TenantRequestContext,
  servicoId: string,
  fotoId: string,
  storage: ArmazenamentoDeFotos = obterArmazenamentoDeFotos(),
) {
  const pendente = await withSerializableTx(db, async tx => {
    const foto = await localizarFoto(tx, ctx, servicoId, fotoId)
    if (foto.removidaEm) {
      if (foto.ordem >= 0 || foto.ordem < -TOTAL_POSICOES) throw new NotFoundError('Foto não encontrada')
      return { ...foto, removidaEm: foto.removidaEm }
    }
    const removidaEm = new Date()
    const ordem = -foto.ordem
    await tx.servicoFoto.update({ where: { id: foto.id }, data: { removidaEm, ordem } })
    return { ...foto, removidaEm, ordem }
  })
  // Uma falha deixa a foto oculta e a remoção pendente pode ser retomada.
  await reconciliarFotoNaLixeira(pendente, storage)
  return { ok: true }
}

export async function restaurarFoto(
  ctx: TenantRequestContext,
  servicoId: string,
  fotoId: string,
  storage: ArmazenamentoDeFotos = obterArmazenamentoDeFotos(),
) {
  const pendente = await withSerializableTx(db, async tx => {
    const foto = await localizarFoto(tx, ctx, servicoId, fotoId)
    if (!foto.removidaEm || foto.ordem === ORDEM_EXPURGO_FOTO || Date.now() - foto.removidaEm.getTime() >= RETENCAO_FOTOS_MS) {
      throw new NotFoundError('Foto fora do prazo de restauração')
    }
    if (foto.ordem < 0 && foto.ordem >= -TOTAL_POSICOES) {
      throw new ConflictError('Remoção de foto em andamento', 'FOTO_EM_MOVIMENTACAO')
    }
    await ordemDisponivel(tx, ctx.salonId, servicoId)
    if (foto.ordem < -TOTAL_POSICOES) return { ...foto, removidaEm: foto.removidaEm }
    const ordem = -foto.ordem - TOTAL_POSICOES
    await tx.servicoFoto.update({ where: { id: foto.id }, data: { ordem } })
    return { ...foto, ordem, removidaEm: foto.removidaEm }
  })

  try {
    const restaurada = await concluirMovimentacao(pendente, () => storage.restaurarDaLixeira(pendente.caminho), async tx => {
      if (Date.now() - pendente.removidaEm.getTime() >= RETENCAO_FOTOS_MS) {
        throw new NotFoundError('Foto fora do prazo de restauração')
      }
      const ordem = await ordemDisponivel(tx, ctx.salonId, servicoId)
      return { ordem, removidaEm: null }
    })
    if (!restaurada) throw new ConflictError('A foto mudou durante a restauração', 'FOTO_EM_MOVIMENTACAO')
    return { ok: true }
  } catch (error) {
    // Se a resposta do armazenamento se perdeu, a foto pode já estar pública. Volta à
    // lixeira e conserva a marca para o expurgo verificar novamente se preciso.
    await compensarFoto('restauração', () => concluirMovimentacao(
      pendente,
      () => storage.moverParaLixeira(pendente.caminho),
      async () => ({ ordem: pendente.ordem }),
    ))
    throw error
  }
}

export async function reordenarFotos(ctx:TenantRequestContext,servicoId:string,ordem:unknown) {
 return withSerializableTx(db,async tx=>{
  await autorizar(tx,ctx,servicoId)
  const ativas=await tx.servicoFoto.findMany({where:{salonId:ctx.salonId,servicoId,removidaEm:null},select:{id:true}})
  const ids=validarOrdemFotos(ordem,ativas.map(f=>f.id))
  for(const [i,id] of ids.entries()) await tx.servicoFoto.update({where:{id},data:{ordem:-i-1}})
  for(const [i,id] of ids.entries()) await tx.servicoFoto.update({where:{id},data:{ordem:i+1}})
  return {ordem:ids}
 })
}
export async function definirHabilitacoes(ctx:TenantRequestContext,profissionalId:string,ids:string[]) {
 return withSerializableTx(db,async tx=>{
  const user=await tx.usuario.findUnique({where:{id:ctx.userId,salonId:ctx.salonId},select:{papel:true,profissionalId:true}})
  if(!user || user.papel!=='gestor' || user.profissionalId!==null) throw new ForbiddenError()
  const p=await tx.profissional.findFirst({where:{id:profissionalId,salonId:ctx.salonId,ativo:true},select:{id:true}})
  if(!p) throw new NotFoundError('Profissional não encontrada')
  const servicos=await tx.servico.findMany({where:{id:{in:ids},salonId:ctx.salonId,ativo:true},select:{id:true}})
  if(servicos.length!==ids.length) throw new NotFoundError('Serviço não encontrado')
  await tx.profissionalServico.deleteMany({where:{salonId:ctx.salonId,profissionalId}})
  if(ids.length) await tx.profissionalServico.createMany({data:ids.map(servicoId=>({salonId:ctx.salonId,profissionalId,servicoId}))})
  return {servicoIds:ids}
 })
}
