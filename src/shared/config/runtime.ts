function urlBaseHttp(value: string | undefined): string | null {
  const raw = value?.trim()
  if (!raw || !/^https?:\/\/[^/]/i.test(raw) || /[\s?#\\]/.test(raw)) return null

  try {
    const url = new URL(raw)
    if (url.username || url.password) return null
    return url.href.replace(/\/+$/, '')
  } catch {
    return null
  }
}

export function exigirAppUrl(): string {
  const configured = process.env.APP_URL?.trim()
  if (!configured && process.env.NODE_ENV !== 'production') return 'http://localhost:3000'

  const url = urlBaseHttp(configured)
  if (!url) throw new Error('APP_URL deve ser uma URL HTTP/HTTPS válida')
  return url
}

type ConfiguracaoStorageFotos =
  | { modo: 'disabled' | 'memoria' }
  | { modo: 'disco'; pasta: string }
  | { modo: 'supabase'; url: string; serviceRoleKey: string }
  | { modo: 'invalido'; variaveis: string[] }

export function lerConfiguracaoStorageFotos(): ConfiguracaoStorageFotos {
  const env = process.env
  const modo = env.FECHOU_STORAGE_MODE?.trim() ?? (env.NODE_ENV === 'production' ? 'supabase' : undefined)
  if (modo === 'disabled') return { modo }
  if (modo === 'disco') {
    const pasta = env.FECHOU_FOTOS_DIR?.trim()
    return pasta?.startsWith('/') ? { modo, pasta } : { modo: 'invalido', variaveis: ['FECHOU_FOTOS_DIR'] }
  }
  if (modo !== undefined && modo !== 'supabase') {
    return { modo: 'invalido', variaveis: ['FECHOU_STORAGE_MODE'] }
  }

  if (!modo && (env.NODE_ENV === 'test' || env.VITEST === 'true')) return { modo: 'memoria' }

  const url = urlBaseHttp(env.SUPABASE_URL)
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (url && serviceRoleKey) return { modo: 'supabase', url, serviceRoleKey }
  if (!modo) return { modo: 'memoria' }

  const variaveis: string[] = []
  if (!url) variaveis.push('SUPABASE_URL')
  if (!serviceRoleKey) variaveis.push('SUPABASE_SERVICE_ROLE_KEY')
  return { modo: 'invalido', variaveis }
}
