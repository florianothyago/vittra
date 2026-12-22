import {NextResponse} from 'next/server'
import {identidade} from '@/modules/identidade'
import {extractTenantContext} from '@/shared/http/tenant-context'
import {errorToHttpResponse} from '@/shared/http/error-mapper'
import {sessionResponse} from '@/shared/http/session-response'
import { agendarEventoServidor } from '@/shared/observability/posthog-server'
export const dynamic='force-dynamic'
export async function GET(request:Request){
 try{return NextResponse.json(await identidade.previewInvite(new URL(request.url).searchParams.get('token')??''),{status:200})}
 catch(error){return errorToHttpResponse(error)}
}
export async function POST(request:Request){
 try{
   const resultado = await identidade.acceptInvite(await request.json())
   // A redefinição de senha usa esta mesma rota, mas não cria conta.
   if (resultado.novaContaId) agendarEventoServidor({ evento: 'invite_accepted', usuarioId: resultado.novaContaId })
   return sessionResponse(resultado, 201)
 }
 catch(error){return errorToHttpResponse(error)}
}
