import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { lerConfiguracaoStorageFotos } from '@/shared/config/runtime'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    await db.$queryRaw(Prisma.sql`SELECT 1`)
    const storage = lerConfiguracaoStorageFotos()
    if (storage.modo === 'invalido') {
      console.error(`Healthcheck de fotos falhou: configuração inválida ou ausente: ${storage.variaveis.join(', ')}`)
      return NextResponse.json({ status: 'degraded', database: 'ok', storage: 'error' }, { status: 503 })
    }
    if (storage.modo === 'disco') {
      try {
        await access(storage.pasta, constants.R_OK | constants.W_OK)
      } catch {
        console.error('Healthcheck de fotos falhou: a pasta de FECHOU_FOTOS_DIR não existe ou não aceita gravação')
        return NextResponse.json({ status: 'degraded', database: 'ok', storage: 'error' }, { status: 503 })
      }
    }
    return NextResponse.json({
      status: 'ok',
      database: 'ok',
      ...(storage.modo === 'disabled' ? { storage: 'disabled' } : {}),
    })
  } catch (error) {
    console.error('Healthcheck do banco falhou:', error)
    return NextResponse.json({ status: 'degraded', database: 'error' }, { status: 503 })
  }
}
