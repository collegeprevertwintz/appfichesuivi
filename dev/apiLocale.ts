/**
 * En développement (`npm run dev`), sert /api/* avec une base Postgres embarquée (PGlite, dossier .dev-db/) :
 * l'application fonctionne sur le poste sans compte Vercel ni Neon.
 */
import type { Plugin, ViteDevServer } from 'vite'
import type { Requete } from '../api/_lib/db'

export function apiLocale(): Plugin {
  let requete: Requete | null = null
  const base = async (): Promise<Requete> => {
    if (requete) return requete
    const { PGlite } = await import('@electric-sql/pglite')
    const db = new PGlite(process.env.DEV_DB ?? '.dev-db')
    requete = async (texte, params = []) => (await db.query(texte, params as any[])).rows as Record<string, any>[]
    return requete
  }
  return {
    name: 'api-locale',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        const { traiter } = (await server.ssrLoadModule('/api/_lib/routes.ts')) as typeof import('../api/_lib/routes')
        let brut = ''
        for await (const morceau of req) brut += morceau
        let corps: unknown = null
        try {
          corps = brut ? JSON.parse(brut) : null
        } catch {
          corps = null
        }
        const route = new URL(req.url, 'http://local').pathname.replace(/^\/api\//, '')
        const r = await traiter(await base(), req.method ?? 'GET', route, corps, { authorization: req.headers.authorization })
        res.statusCode = r.statut
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.end(JSON.stringify(r.corps))
      })
    }
  }
}
