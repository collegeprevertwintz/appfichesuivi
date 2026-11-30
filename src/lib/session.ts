/**
 * Session conservée sur l'appareil (IndexedDB) : le jeton et la clé d'établissement, rangée comme clé
 * « non exportable » : le navigateur peut s'en servir pour déchiffrer, mais aucun script ne peut la lire.
 */
import type { Role } from '../shared/types'

export interface Session {
  role: Role
  jeton: string
  expire: number
  cle: CryptoKey
  /** clé d'établissement chiffrée par le mot de passe du rôle (pour la rouvrir en mode exportable) */
  cleEnveloppee: string
}

const BASE = 'fiches-suivi'
const MAGASIN = 'session'

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(BASE, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN)
    r.onsuccess = () => ok(r.result)
    r.onerror = () => ko(r.error)
  })
}

async function operation<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await ouvrir()
  return new Promise((ok, ko) => {
    const t = db.transaction(MAGASIN, mode)
    const r = f(t.objectStore(MAGASIN))
    t.oncomplete = () => {
      db.close()
      ok(r.result as T)
    }
    t.onerror = () => ko(t.error)
  })
}

export async function lireSession(): Promise<Session | null> {
  try {
    const s = await operation<Session | undefined>('readonly', (m) => m.get('courante'))
    return s && s.expire > Date.now() ? s : null
  } catch {
    return null
  }
}

export const ecrireSession = (s: Session) => operation('readwrite', (m) => m.put(s, 'courante'))
export const effacerSession = () => operation('readwrite', (m) => m.delete('courante')).catch(() => undefined)
