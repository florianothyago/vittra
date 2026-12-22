import { fotoPublica } from '@/modules/catalogo'
import { errorToHttpResponse } from '@/shared/http/error-mapper'

export async function GET(req: Request, { params }: { params: Promise<{ caminho: string[] }> }) {
  try {
    const { caminho } = await params
    const foto = await fotoPublica(caminho.join('/'))
    if (!foto) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })

    // O nome é único e o conteúdo não muda. no-cache faz o navegador confirmar se a foto ainda está publicada.
    const etag = `"${caminho.at(-1)}"`
    const headers = { 'Cache-Control': 'no-cache', ETag: etag }
    if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers })
    return new Response(new Uint8Array(foto), { headers: { ...headers, 'Content-Type': 'image/webp' } })
  } catch (error) {
    return errorToHttpResponse(error)
  }
}
