import {CatalogoUseCases} from './application/use-cases/CatalogoUseCases'
import {PrismaCatalogoRepository} from './infrastructure/PrismaCatalogoRepository'
export const catalogo=new CatalogoUseCases(new PrismaCatalogoRepository())
export {
 prepareExtraUpdate,
 prepareExtraWrite,
 prepareProfessionalUpdate,
 prepareProfessionalWrite,
 prepareRuleUpdate,
 prepareRuleWrite,
 prepareServiceUpdate,
 prepareServiceWrite,
 validateCatalogCommand,
 validCatalogInput,
 validRule,
} from './domain/CatalogPolicy'
export type {
 CatalogExtraRow,
 CatalogoTx,
 CatalogProfessionalRow,
 CatalogServiceRow,
 ExtraWrite,
 ProfessionalWrite,
 RuleTarget,
 RuleWrite,
 ServiceWrite,
} from './application/ports/CatalogoContracts'
import { identidade } from '@/modules/identidade'
import { requireRole } from '@/shared/http/tenant-context'
import type { TenantRequestContext } from '@/shared/http/tenant-context'
import { adicionarFoto, removerFoto, reordenarFotos, restaurarFoto } from './infrastructure/PrismaFotosV3'
async function autorizarGestora(ctx:TenantRequestContext){requireRole(ctx,['gestor']);await identidade.authorizeActiveSession(ctx)}
export async function postarFoto(ctx:TenantRequestContext,id:string,autorizacao:unknown,bytes:Uint8Array){await autorizarGestora(ctx);return adicionarFoto(ctx,id,autorizacao,bytes)}
export async function desfazerExclusaoFoto(ctx: TenantRequestContext, id: string, fotoId: string) {
  await autorizarGestora(ctx)
  return restaurarFoto(ctx, id, fotoId)
}
export async function excluirFoto(ctx:TenantRequestContext,id:string,fotoId:string){await autorizarGestora(ctx);return removerFoto(ctx,id,fotoId)}
export async function ordenarFotos(ctx:TenantRequestContext,id:string,ordem:unknown){await autorizarGestora(ctx);return reordenarFotos(ctx,id,ordem)}
import { lerFotoEmDisco } from './infrastructure/obterArmazenamentoDeFotos'
export async function fotoPublica(caminho: string) { return lerFotoEmDisco(caminho) }
import { validarHabilitacoes } from './application/fotos'
import { definirHabilitacoes } from './infrastructure/PrismaFotosV3'
export async function atualizarHabilitacoes(ctx:TenantRequestContext,id:string,input:unknown) { await autorizarGestora(ctx); return definirHabilitacoes(ctx,id,validarHabilitacoes(input)) }
import { carregarVitrine } from './infrastructure/PrismaVitrineV3'
import { montarVitrine } from './application/vitrine'
import { disponibilidadePublicaV3 } from '@/modules/agenda'
export async function vitrinePublica(slug:string) {
 const d=await carregarVitrine(slug,new Date())
 const servicos=d.servicos
 const ofertas=await Promise.all(servicos.map(async s=>{
  const first=new Date(`${d.hoje}T00:00:00Z`), datas=Array.from({length:d.janelaDias+1},(_,i)=>new Date(first.getTime()+i*86400000).toISOString().slice(0,10))
  const meses=[...new Set(datas.map(x=>x.slice(0,7)))]; let proximo:string|null=null; let hoje:string[]=[]; const porProfissional:Record<string,string>={}
  for(const mes of meses) {
   const query=new URLSearchParams({slug,servicoId:s.id,mes})
   const response=await disponibilidadePublicaV3(query)
   if(!response.dias) continue
   const relevantes=response.dias.filter(x=>x.data>=d.hoje && (x.nivel==='livre'||x.nivel==='pouco'))
   for(const dia of relevantes) {
    const result=await disponibilidadePublicaV3(new URLSearchParams({slug,servicoId:s.id,data:dia.data}))
    if(!result.horarios) continue
    if(dia.data===d.hoje) hoje=result.horarios.map(x=>x.inicio)
    if(!proximo && result.horarios.length) proximo=result.horarios[0].inicio
    for(const h of result.horarios) if(!porProfissional[h.profissionalId]) porProfissional[h.profissionalId]=h.inicio
    if(proximo && s.profissionais.every(p=>porProfissional[p.id])) break
   }
   if(proximo && s.profissionais.every(p=>porProfissional[p.id])) break
  }
  return {id:s.id,proximo,hoje,porProfissional}
 }))
 return montarVitrine({...d,servicos:d.servicos.map(s=>({...s,profissionais:s.profissionais.map(p=>({...p,proximoHorario:ofertas.find(o=>o.id===s.id)?.porProfissional[p.id]??null}))}))},async id=>ofertas.find(x=>x.id===id)?.proximo??null,ofertas.flatMap(x=>x.hoje))
}
import { destinoLinkProfissional as buscarDestinoLinkProfissional } from './infrastructure/PrismaLinkProfissional'
export const destinoLinkProfissional=(slug:string,apelido:string)=>buscarDestinoLinkProfissional(slug,apelido)
