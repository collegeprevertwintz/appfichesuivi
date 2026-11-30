/** Opérations de compte côté navigateur : initialisation, connexion, mots de passe, clé de secours. */
import { cleDeSecours, deriver, desenvelopper, nouvelleCle, ouvrirCleDeSecours, preparerRole, preuveDeCle } from '../shared/crypto'
import type { EtatServeur, Role } from '../shared/types'
import { appel, definirJeton } from './api'
import { ecrireSession, effacerSession, type Session } from './session'

export const lireEtat = () => appel<EtatServeur>('GET', 'etat')

export const LONGUEUR_MIN: Record<Role, number> = { gestion: 10, pp: 8, prof: 8 }

export function verifierMotDePasse(role: Role, mdp: string, confirmation?: string): string | null {
  if (mdp.length < LONGUEUR_MIN[role]) return `Au moins ${LONGUEUR_MIN[role]} caractères.`
  if (confirmation !== undefined && mdp !== confirmation) return 'Les deux saisies ne correspondent pas.'
  return null
}

/** Crée la clé d'établissement et les trois mots de passe. Renvoie la clé de secours à imprimer. */
export async function initialiser(p: { etablissement: string; gestion: string; prof: string; pp: string | null }): Promise<string> {
  const cle = await nouvelleCle()
  const [gestion, prof, pp] = await Promise.all([preparerRole(p.gestion, cle), preparerRole(p.prof, cle), p.pp ? preparerRole(p.pp, cle) : null])
  await appel('POST', 'initialiser', { etablissement: p.etablissement, roles: { gestion, prof, pp }, preuve: await preuveDeCle(cle) })
  return cleDeSecours(cle)
}

export async function connecter(etat: EtatServeur, role: Role, motDePasse: string): Promise<Session> {
  const pub = etat.roles[role]
  if (!pub?.actif) throw new Error('Ce profil de connexion est désactivé.')
  const { kek, auth } = await deriver(motDePasse, pub.sel, pub.iterations)
  const r = await appel<{ jeton: string; cle: string; expire: number }>('POST', 'connexion', { role, auth })
  const s: Session = { role, jeton: r.jeton, expire: r.expire, cle: await desenvelopper(r.cle, kek), cleEnveloppee: r.cle }
  await ecrireSession(s)
  definirJeton(s.jeton)
  return s
}

export async function deconnecter(): Promise<void> {
  definirJeton(null)
  await effacerSession()
}

/** Rouvre la clé d'établissement en mode exportable (nécessaire pour définir un autre mot de passe). */
export async function cleExportable(etat: EtatServeur, session: Session, motDePasse: string): Promise<CryptoKey> {
  const pub = etat.roles[session.role]!
  const { kek } = await deriver(motDePasse, pub.sel, pub.iterations)
  return desenvelopper(session.cleEnveloppee, kek, true)
}

export async function changerMotDePasse(cle: CryptoKey, role: Role, nouveau: string | null): Promise<EtatServeur> {
  return appel<EtatServeur>('PUT', 'role', { role, secret: nouveau === null ? null : await preparerRole(nouveau, cle) })
}

export async function recuperer(texteCle: string, nouveauMdpGestion: string): Promise<void> {
  const cle = await ouvrirCleDeSecours(texteCle)
  await appel('POST', 'recuperation', { preuve: await preuveDeCle(cle), gestion: await preparerRole(nouveauMdpGestion, cle) })
}

export { cleDeSecours }
