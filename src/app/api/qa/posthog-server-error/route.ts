import { errorToHttpResponse } from '@/shared/http/error-mapper'
import { extractTenantContext, requireRole } from '@/shared/http/tenant-context'

export async function POST(request: Request): Promise<Response> {
  if (process.env.VITTRA_QA_POSTHOG_SERVER_ERROR !== '1' || request.headers.get('x-vittra-qa') !== '1') {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  }

  try {
    requireRole(extractTenantContext(request), ['gestor'])
    throw new Error('Falha sintética de QA do PostHog')
  } catch (error) {
    return errorToHttpResponse(error)
  }
}
