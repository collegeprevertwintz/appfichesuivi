/** Empreintes, comparaisons à temps constant et jetons de session signés (HMAC). */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Role } from '../../src/shared/types.js'

export const empreinte = (s: string) => createHash('sha256').update(s, 'utf8').digest('base64')

export function egal(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export const nouveauSecret = () => randomBytes(32).toString('base64')

export interface Jeton {
  r: Role
  /** génération du mot de passe : un changement de mot de passe invalide les anciennes sessions */
  g: number
  /** expiration (ms depuis 1970) */
  exp: number
}

/** Durée de session par rôle : les professeurs restent connectés sur leur téléphone toute l'année. */
export const DUREES: Record<Role, number> = {
  gestion: 7 * 86400_000,
  pp: 30 * 86400_000,
  prof: 300 * 86400_000
}

const b64url = (b: Buffer) => b.toString('base64url')

export function signer(j: Jeton, secret: string): string {
  const corps = b64url(Buffer.from(JSON.stringify(j)))
  return `${corps}.${b64url(createHmac('sha256', secret).update(corps).digest())}`
}

export function verifier(jeton: string, secret: string): Jeton | null {
  const [corps, sig] = jeton.split('.')
  if (!corps || !sig) return null
  if (!egal(sig, b64url(createHmac('sha256', secret).update(corps).digest()))) return null
  try {
    const j = JSON.parse(Buffer.from(corps, 'base64url').toString('utf8')) as Jeton
    return j.exp > Date.now() ? j : null
  } catch {
    return null
  }
}
