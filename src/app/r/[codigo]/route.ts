import { destinoReservaCurta } from '@/modules/agenda'
import { errorToHttpResponse } from '@/shared/http/error-mapper'
export async function GET(_req:Request,{params}:{params:Promise<{codigo:string}>}){
 // Location relativo: atrás do proxy, req.url traz o endereço interno (0.0.0.0:3000).
 try {const {codigo}=await params;const location=await destinoReservaCurta(codigo);return new Response(null,{status:302,headers:{Location:location,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})}catch(e){return errorToHttpResponse(e)}
}
