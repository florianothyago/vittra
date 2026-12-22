import { projetarPara } from '../projetar-para'
import { DomainError,ConviteExpiradoError,ConflictError,ForbiddenError,NotFoundError,UnauthorizedError,ValidationError } from '@/shared/errors/domain-errors'
import type { TenantRequestContext } from '@/shared/http/tenant-context'
import { requireRole } from '@/shared/http/tenant-context'
import { assertActiveIdentity, normalizeEmail, normalizeSalonChanges, RateLimitExceededError, validatePassword,validateSlug } from '../../domain/IdentityPolicy'
import type { ActiveIdentitySnapshot } from '../../domain/IdentityPolicy'
import type { IIdentidadeRepository,IIdentityCrypto,IIdentityRateLimiter,IdentityInput,SalonConfigInput,InviteClaims} from '../ports/IIdentidadeRepository'
import type { ConfigResult, MeResult } from '../ports/IdentidadeResults'
export class IdentidadeUseCases{
 constructor(
  private readonly repo:IIdentidadeRepository,
  private readonly crypto:IIdentityCrypto,
  private readonly rateLimiter?:IIdentityRateLimiter,
 ){}
 private async session(user:{id:string;salonId:string;email:string;papel:string;profissionalId:string|null;sessoesValidasDesde?:Date|null}){if (!['gestor','profissional','recepcionista'].includes(user.papel) || (user.papel === 'profissional') !== Boolean(user.profissionalId)) throw new ForbiddenError('Papel ou vínculo inválido'); return this.crypto.signSession({userId:user.id,salonId:user.salonId,email:user.email,role:user.papel as 'gestor'|'profissional'|'recepcionista',profissionalId:user.profissionalId??null,sessionVersion:String(user.sessoesValidasDesde?.getTime()??0)})}
 private async enforceRateLimit(scope:string,key:string,maxAttempts=5,windowMs=15*60*1000){
  if(!this.rateLimiter)return
  const decision=await this.rateLimiter.consume({scope,key,maxAttempts,windowMs})
  if(!decision.allowed)throw new RateLimitExceededError(decision.retryAfterSeconds)
 }
 async login(input:IdentityInput){
  if(!input.email||!input.senha)throw new ValidationError('Email e senha obrigatorios')
  const email=normalizeEmail(input.email)
  await this.enforceRateLimit('login',email)
  let user
  try { user=await this.repo.userByEmail(email) } catch { throw new DomainError('Serviço temporariamente indisponível','SERVICE_UNAVAILABLE',503) }
  if(!user||!await this.crypto.verify(input.senha,user.senha))throw new UnauthorizedError('Email ou senha incorretos')
  if(user.profissionalId&&(!user.profissional?.ativo||user.profissional.salonId!==user.salonId))throw new ForbiddenError('Profissional inativa ou de outro salão')
  if(this.rateLimiter)await this.rateLimiter.reset('login',email)
  return {userId:user.id,body:{ok:true,nome:user.nome,papel:user.papel},sessionToken:await this.session(user)}
 }
 async register(input:IdentityInput){
  if(!input.nome||!input.email||!input.senha||!input.nomeSalao||!input.slug)throw new ValidationError('Todos os campos sao obrigatorios')
  const email=normalizeEmail(input.email)
  validatePassword(input.senha);validateSlug(input.slug)
  await this.enforceRateLimit('register',email)
  const senhaHash=await this.crypto.hash(input.senha)
  const {usuario,salao}=typeof this.repo.registrationUnitOfWork==='function'
   ? await this.repo.registrationUnitOfWork().run(async tx=>{
      if(await tx.emailTaken(email))throw new ConflictError('Email ja cadastrado')
      if(await tx.slugTaken(input.slug!))throw new ConflictError('Link ja esta em uso, escolha outro')
      const createdSalon=await tx.insertSalon(input.nomeSalao!,input.slug!)
      const createdUser=await tx.insertManager(createdSalon.id,{nome:input.nome!,email,senhaHash})
      return {salao:createdSalon,usuario:createdUser}
     })
   : await this.repo.register({nome:input.nome,email,nomeSalao:input.nomeSalao,slug:input.slug,senhaHash})
  return {userId:usuario.id,body:{ok:true,nome:usuario.nome,slug:salao.slug},sessionToken:await this.session(usuario)}
 }
 async invite(ctx:TenantRequestContext,input:IdentityInput){
  requireRole(ctx,['gestor'])
  if(!input.profissionalId||!input.email)throw new ValidationError('profissionalId e email sao obrigatorios')
  const email=normalizeEmail(input.email)
  await this.repo.inviteTarget(ctx.salonId,input.profissionalId,email)
  const token=await this.crypto.signInvite({salonId:ctx.salonId,profissionalId:input.profissionalId,email,convidadoPorId:ctx.userId})
  await this.repo.registerInvite?.(ctx.salonId,input.profissionalId,new Date(Date.now()+48*3600000))
  return {ok:true,token,conviteUrl:`/aceitar-convite?token=${token}`,email,profissionalId:input.profissionalId}
 }
 async inviteReceptionist(ctx:TenantRequestContext,input:IdentityInput){
  requireRole(ctx,['gestor'])
  const email=normalizeEmail(input.email)
  if(await this.repo.userByEmail(email))throw new ConflictError('Email ja cadastrado')
  const token=await this.crypto.signInvite({salonId:ctx.salonId,email,role:'recepcionista',convidadoPorId:ctx.userId})
  return {ok:true,token,conviteUrl:`/aceitar-convite?token=${token}`,email,role:'recepcionista'}
 }
 async access(ctx:TenantRequestContext,input:IdentityInput){
  requireRole(ctx,['gestor']);if(!input.profissionalId||!input.email)throw new ValidationError('Profissional, email e senha obrigatorios');if(!input.senha)return this.invite(ctx,input)
  const email=normalizeEmail(input.email)
  validatePassword(input.senha);await this.repo.inviteTarget(ctx.salonId,input.profissionalId,email)
  const senhaHash=await this.crypto.hash(input.senha)
  const user=typeof this.repo.identityUnitOfWork==='function'
   ? await this.repo.identityUnitOfWork(ctx).run(async tx=>{
      const prof=await tx.activeProfessional(input.profissionalId!)
      if(!prof||prof.ativo===false)throw new ForbiddenError('Profissional inativa ou nao encontrada')
      if(await tx.emailTaken(email))throw new ConflictError('Email ja cadastrado')
      if(await tx.professionalHasUser(input.profissionalId!))throw new ConflictError('Este profissional ja tem acesso ao sistema')
      return tx.insertProfessionalUser({profissionalId:input.profissionalId!,nome:prof.nome,email,senhaHash})
     })
   : await this.repo.accept(ctx.salonId,input.profissionalId,email,senhaHash)
  return {ok:true,id:user.id,email:user.email,nome:user.nome}
 }
 /** Quem entra no app além da gestora (Configurações › Acessos). */
 async teamAccess(ctx:TenantRequestContext){
  requireRole(ctx,['gestor']);await this.authorizeActiveSession(ctx)
  return (await this.repo.teamUsers(ctx.salonId)).map(u=>({id:u.id,nome:u.nome,email:u.email,papel:u.papel,profissionalId:u.profissionalId}))
 }
 /** D-03: a gestora gera um link de nova senha para alguém da equipe; a senha dela não passa por este caminho. */
 async resetLink(ctx:TenantRequestContext,input:{usuarioId?:string;profissionalId?:string}){
  requireRole(ctx,['gestor']);await this.authorizeActiveSession(ctx)
  const alvo=await this.repo.teamUser(ctx.salonId,input)
  if(!alvo||alvo.papel==='gestor')throw new NotFoundError('Pessoa da equipe não encontrada')
  const token=await this.crypto.signInvite({salonId:ctx.salonId,email:alvo.email,redefinirUsuarioId:alvo.id,sessionVersion:String(alvo.sessoesValidasDesde?.getTime()??0),convidadoPorId:ctx.userId,...(alvo.profissionalId?{profissionalId:alvo.profissionalId,role:'profissional' as const}:{role:'recepcionista' as const})})
  return {ok:true,conviteUrl:`/aceitar-convite?token=${token}`,email:alvo.email}
 }
 /** Link já usado (emitido antes da última troca) ou de outra conta não vale. */
 private async resetTarget(payload:InviteClaims){
  const alvo=await this.repo.teamUser(payload.salonId,{usuarioId:payload.redefinirUsuarioId})
  const usado=payload.sessionVersion===undefined || payload.sessionVersion!==String(alvo?.sessoesValidasDesde?.getTime()??0)
  if(!alvo||alvo.papel==='gestor'||normalizeEmail(payload.email)!==alvo.email||usado)throw new ValidationError('Este link já foi usado ou não vale mais. Peça um novo à gestora.')
  return alvo
 }
 private async verificarConviteAtivo(token: string) {
  const payload=await this.crypto.verifyInvite(token)
  if(!payload){
   const expired=await this.crypto.expiredInvite?.(token)
   const salon=expired?await this.repo.salon(expired.salonId):null
   if(salon) throw new ConviteExpiradoError({nome:salon.nome,whatsapp:salon.whatsapp??null})
   throw new ValidationError('Este link de convite está incompleto ou não vale mais.')
  }
  // Links antigos sem autora usam a última recuperação registrada no próprio salão.
  const issuer = await this.repo.inviteIssuerCutoff(payload.salonId, payload.convidadoPorId)
  const cutoff = issuer?.sessoesValidasDesde
  if ((payload.convidadoPorId && !issuer) ||
      (cutoff && (payload.iat === undefined || payload.iat * 1000 < cutoff.getTime()))) {
   throw new ValidationError('Este link não vale mais. Peça um novo à gestora.', 'INVITE_REVOKED')
  }
  return payload
 }
 async previewInvite(token:string){
  const payload = await this.verificarConviteAtivo(token)
  if(payload.redefinirUsuarioId){
   const alvo=await this.resetTarget(payload);const salon=await this.repo.salon(payload.salonId);if(!salon)throw new NotFoundError('Salao nao encontrado')
   return {ok:true,redefinicao:true,email:alvo.email,salonNome:salon.nome,convidadoPor:null,...(alvo.profissionalId?{profissionalId:alvo.profissionalId,profissionalNome:alvo.nome,whatsapp:null}:{role:'recepcionista' as const,nome:alvo.nome})}
  }
  const email=normalizeEmail(payload.email)
  if(payload.role === 'recepcionista') { const salon=await this.repo.salon(payload.salonId); if(!salon)throw new NotFoundError('Salao nao encontrado'); if(await this.repo.userByEmail(email))throw new ConflictError('Email ja cadastrado'); return {ok:true,email,role:'recepcionista',salonNome:salon.nome} }
  if(!payload.profissionalId)throw new ValidationError('Convite inválido')
  const target=await this.repo.inviteTarget(payload.salonId,payload.profissionalId,email)
  const salon=target.salon??await this.repo.salon(payload.salonId);if(!salon)throw new NotFoundError('Salao nao encontrado')
  const detalhes=await this.repo.inviteDetails?.(payload.salonId,payload.profissionalId,payload.convidadoPorId)
  return {ok:true,email,profissionalId:payload.profissionalId,profissionalNome:target.nome,salonNome:salon.nome,whatsapp:detalhes?.whatsapp??null,convidadoPor:detalhes?.convidadoPor??null}
 }
 async acceptInvite(input:IdentityInput){
  if(!input.token||!input.senha)throw new ValidationError('Token e senha sao obrigatorios')
  validatePassword(input.senha)
  const payload = await this.verificarConviteAtivo(input.token)
  if(payload.redefinirUsuarioId){
   const alvo=await this.resetTarget(payload)
   const user=await this.repo.resetPassword(payload.salonId,alvo.id,alvo.email,await this.crypto.hash(input.senha),new Date(),alvo.sessoesValidasDesde)
   return {novaContaId:null,body:{ok:true,redirect:user.papel==='profissional'?'/profissional':'/',usuario:{id:user.id,email:user.email,nome:user.nome,role:user.papel}},sessionToken:await this.session(user)}
  }
  const email=normalizeEmail(payload.email)
  const senhaHash=await this.crypto.hash(input.senha)
  if(payload.role === 'recepcionista') {
   if(!input.nome?.trim())throw new ValidationError('Nome obrigatório')
   const inviteCtx:TenantRequestContext={salonId:payload.salonId,userId:'invite:recepcionista',role:'recepcionista',profissionalId:null}
   const user=await this.repo.identityUnitOfWork(inviteCtx).run(async tx=>{
    if(!await tx.salon())throw new NotFoundError('Salao nao encontrado')
    if(await tx.emailTaken(email))throw new ConflictError('Email ja cadastrado')
    return tx.insertReceptionistUser({nome:input.nome!.trim(),email,senhaHash})
   })
   return {novaContaId:user.id,body:{ok:true,redirect:'/',usuario:{id:user.id,email:user.email,nome:user.nome,role:'recepcionista'}},sessionToken:await this.session(user)}
  }
  if(!payload.profissionalId)throw new ValidationError('Convite inválido')
  const inviteCtx:TenantRequestContext={salonId:payload.salonId,userId:`invite:${payload.profissionalId}`,role:'profissional',profissionalId:payload.profissionalId}
  const user=typeof this.repo.identityUnitOfWork==='function'
   ? await this.repo.identityUnitOfWork(inviteCtx).run(async tx=>{
      const prof=await tx.activeProfessional(payload.profissionalId!)
      if(!prof||prof.ativo===false)throw new ForbiddenError('Profissional inativa ou nao encontrada')
      if(await tx.emailTaken(email))throw new ConflictError('Email ja cadastrado')
      if(await tx.professionalHasUser(payload.profissionalId!))throw new ConflictError('Este profissional ja tem acesso ao sistema')
      return tx.insertProfessionalUser({profissionalId:payload.profissionalId!,nome:prof.nome,email,senhaHash})
     })
   : await this.repo.accept(payload.salonId,payload.profissionalId,email,senhaHash)
  return {novaContaId:user.id,body:{ok:true,redirect:'/profissional',usuario:{id:user.id,email:user.email,nome:user.nome,role:'profissional'}},sessionToken:await this.session(user)}
 }
 async me(ctx:TenantRequestContext){return projetarPara(ctx.role,await this.repo.me(ctx))}
 async authorizeActiveSession(ctx:TenantRequestContext):Promise<void>{
  const snapshot:ActiveIdentitySnapshot|null=await this.repo.activeIdentity(ctx)
  assertActiveIdentity(ctx,snapshot)
 }
 async config(ctx:TenantRequestContext,input?:SalonConfigInput):Promise<ConfigResult>{
  requireRole(ctx,['gestor'])
  await this.authorizeActiveSession(ctx)
  if(!input)return this.repo.config(ctx)
  if(typeof this.repo.identityUnitOfWork==='function'){
   return this.repo.identityUnitOfWork(ctx).run(async tx=>{
    const current=await tx.salon()
    if(!current)throw new NotFoundError('Salao nao encontrado')
    const changes=normalizeSalonChanges(current,input)
    if(changes.slug!==undefined&&await tx.slugTakenByOtherSalon(changes.slug)){
     throw new ConflictError('slug ja em uso')
    }
    return tx.updateSalon(changes)
   })
  }
  return this.repo.config(ctx,input)
 }
 async onboarding(ctx:TenantRequestContext){requireRole(ctx,['gestor']);await this.authorizeActiveSession(ctx);return this.repo.onboarding(ctx)}
}
