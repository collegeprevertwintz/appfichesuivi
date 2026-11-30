/** Point d'entrée Vercel : /api/<route> (voir api/_lib/routes.ts). */
import { baseNeon } from './_lib/db.js'
import { traiter } from './_lib/routes.js'

async function repondre(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const route = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '')
  let corps: unknown = null
  if (request.method !== 'GET') {
    try {
      corps = await request.json()
    } catch {
      corps = null
    }
  }
  const r = await traiter(baseNeon(), request.method, route, corps, { authorization: request.headers.get('authorization') ?? undefined })
  return new Response(JSON.stringify(r.corps), {
    status: r.statut,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  })
}

export const GET = repondre
export const POST = repondre
export const PUT = repondre
