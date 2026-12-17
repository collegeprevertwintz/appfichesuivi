/**
 * Logique du serveur, indépendante de Vercel (testable avec une base en mémoire).
 * Le serveur ne fait que : vérifier les jetons, appliquer les droits de chaque rôle, et stocker des blocs chiffrés.
 */
import type { EtatServeur, Role, RolePublic, RoleSecret } from '../../src/shared/types.js'
import { preparer, type Requete } from './db.js'
import { DUREES, egal, empreinte, nouveauSecret, signer, verifier, type Jeton } from './securite.js'

export interface Reponse {
  statut: number
  corps: unknown
}

interface RoleStocke {
  sel: string
  iterations: number
  authEmpreinte: string
  cle: string
  gen: number
  echecs: number
  bloqueJusqua: number
}

interface Installation {
  etablissement: string
  secret: string
  preuveEmpreinte: string
  roles: Partial<Record<Role, RoleStocke | null>>
  creeLe: string
}

const ROLES: Role[] = ['gestion', 'pp', 'prof']

/**
 * Blocs chiffrés stockés tels quels. Lecture : tout profil connecté. Écriture : profils listés.
 * Chaque écriture précise la version lue : deux postes ne peuvent pas s'écraser mutuellement.
 */
const BLOCS: Record<string, Role[]> = {
  referentiel: ['gestion'],
  fiches: ['gestion', 'pp'],
  /** étiquettes proposées aux professeurs, réglées par la direction */
  etiquettes: ['gestion']
}
const MAX_BLOC = 4_000_000
const MAX_SAISIE = 8_000
/** Historique qu'un professeur peut relire (ses propres saisies, pour la tendance). */
const HISTORIQUE_PROF_JOURS = 120

/** Date du jour à Paris (AAAA-MM-JJ), quelle que soit l'heure du serveur. */
export const aujourdhuiParis = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
const ilYa = (jours: number) => aujourdhuiParis(new Date(Date.now() - jours * 86400000))
const estDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const estId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(v)

class ErreurHttp extends Error {
  constructor(public statut: number, message: string) {
    super(message)
  }
}
const refuser = (statut: number, message: string): never => {
  throw new ErreurHttp(statut, message)
}

// ------------------------------------------------------------------ installation

async function lireInstallation(q: Requete): Promise<Installation | null> {
  const [l] = await q(`SELECT valeur FROM config WHERE cle = 'installation'`)
  return (l?.valeur as Installation) ?? null
}

async function ecrireInstallation(q: Requete, i: Installation): Promise<void> {
  await q(`UPDATE config SET valeur = $1 WHERE cle = 'installation'`, [JSON.stringify(i)])
}

function etatPublic(i: Installation | null): EtatServeur {
  if (!i) return { initialise: false, etablissement: null, roles: {} }
  const roles: Partial<Record<Role, RolePublic>> = {}
  for (const r of ROLES) {
    const x = i.roles[r]
    roles[r] = x ? { sel: x.sel, iterations: x.iterations, actif: true } : { sel: '', iterations: 0, actif: false }
  }
  return { initialise: true, etablissement: i.etablissement, roles }
}

// ------------------------------------------------------------------ validation

const chaine = (v: unknown, max = 1000): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const estRole = (v: unknown): v is Role => typeof v === 'string' && (ROLES as string[]).includes(v)

function roleSecret(v: unknown): RoleSecret {
  const x = v as RoleSecret
  if (!x || !chaine(x.sel, 100) || !chaine(x.auth, 100) || !chaine(x.cle, 200) || !Number.isInteger(x.iterations) || x.iterations < 100_000) {
    refuser(400, 'Paramètres de mot de passe invalides.')
  }
  return { sel: x.sel, iterations: x.iterations, auth: x.auth, cle: x.cle }
}

const stocker = (s: RoleSecret, gen: number): RoleStocke => ({ sel: s.sel, iterations: s.iterations, authEmpreinte: empreinte(s.auth), cle: s.cle, gen, echecs: 0, bloqueJusqua: 0 })

// ------------------------------------------------------------------ sessions

function session(i: Installation | null, entetes: Record<string, string | undefined>, ...autorises: Role[]): Jeton {
  if (!i) refuser(409, "L'application n'est pas encore initialisée.")
  const brut = (entetes.authorization ?? '').replace(/^Bearer\s+/i, '')
  const j = brut ? verifier(brut, i!.secret) : null
  const role = j ? i!.roles[j.r] : null
  if (!j || !role || role.gen !== j.g) refuser(401, 'Session expirée : reconnectez-vous.')
  if (autorises.length && !autorises.includes(j!.r)) refuser(403, "Ce profil n'a pas accès à cette fonction.")
  return j!
}

// ------------------------------------------------------------------ routes

export async function traiter(q: Requete, methode: string, route: string, corps: any, entetes: Record<string, string | undefined>): Promise<Reponse> {
  try {
    await preparer(q)
    return await router(q, methode.toUpperCase(), route, corps ?? {}, entetes)
  } catch (e) {
    if (e instanceof ErreurHttp) return { statut: e.statut, corps: { erreur: e.message } }
    console.error(e)
    return { statut: 500, corps: { erreur: 'Erreur du serveur.' } }
  }
}

async function router(q: Requete, m: string, route: string, corps: any, entetes: Record<string, string | undefined>): Promise<Reponse> {
  const i = await lireInstallation(q)
  const ok = (c: unknown = { ok: true }): Reponse => ({ statut: 200, corps: c })

  if (Object.hasOwn(BLOCS, route) && (m === 'GET' || m === 'PUT')) {
    if (m === 'GET') {
      session(i, entetes)
      const [l] = await q(`SELECT donnees, version FROM blocs WHERE nom = $1`, [route])
      return ok(l ? { version: l.version, donnees: l.donnees } : { version: 0, donnees: null })
    }
    session(i, entetes, ...BLOCS[route])
    if (!chaine(corps.donnees, MAX_BLOC)) refuser(413, 'Données manquantes ou trop volumineuses.')
    if (!Number.isInteger(corps.version) || corps.version < 0) refuser(400, 'Version manquante.')
    const v = corps.version as number
    const r =
      v === 0
        ? await q(`INSERT INTO blocs (nom, donnees, version) VALUES ($1, $2, 1) ON CONFLICT (nom) DO NOTHING RETURNING version`, [route, corps.donnees])
        : await q(`UPDATE blocs SET donnees = $2, version = version + 1, modifie_le = now() WHERE nom = $1 AND version = $3 RETURNING version`, [route, corps.donnees, v])
    if (!r.length) refuser(409, "Les données ont été modifiées depuis un autre poste : rechargez la page avant d'enregistrer.")
    return ok({ version: r[0].version })
  }

  switch (`${m} ${route}`) {
    case 'GET etat':
      return ok(etatPublic(i))

    case 'POST initialiser': {
      if (i) refuser(409, "L'application est déjà initialisée.")
      if (!chaine(corps.etablissement, 120)) refuser(400, "Nom de l'établissement manquant.")
      if (!chaine(corps.preuve, 100)) refuser(400, 'Preuve de clé manquante.')
      const inst: Installation = {
        etablissement: corps.etablissement.trim(),
        secret: nouveauSecret(),
        preuveEmpreinte: empreinte(corps.preuve),
        roles: {
          gestion: stocker(roleSecret(corps.roles?.gestion), 1),
          prof: stocker(roleSecret(corps.roles?.prof), 1),
          pp: corps.roles?.pp ? stocker(roleSecret(corps.roles.pp), 1) : null
        },
        creeLe: new Date().toISOString()
      }
      const r = await q(`INSERT INTO config (cle, valeur) VALUES ('installation', $1) ON CONFLICT (cle) DO NOTHING RETURNING cle`, [JSON.stringify(inst)])
      if (!r.length) refuser(409, "L'application est déjà initialisée.")
      return ok()
    }

    case 'POST connexion': {
      if (!i) refuser(409, "L'application n'est pas encore initialisée.")
      if (!estRole(corps.role) || !chaine(corps.auth, 100)) refuser(400, 'Requête invalide.')
      const role = i!.roles[corps.role as Role]
      if (!role) refuser(403, 'Ce profil de connexion est désactivé.')
      const maintenant = Date.now()
      if (role!.bloqueJusqua > maintenant) {
        refuser(429, `Trop d'essais : réessayez dans ${Math.ceil((role!.bloqueJusqua - maintenant) / 1000)} s.`)
      }
      if (!egal(empreinte(corps.auth), role!.authEmpreinte)) {
        role!.echecs++
        if (role!.echecs >= 5) role!.bloqueJusqua = maintenant + Math.min(15 * 60_000, 30_000 * 2 ** (role!.echecs - 5))
        await ecrireInstallation(q, i!)
        refuser(401, 'Mot de passe incorrect.')
      }
      if (role!.echecs) {
        role!.echecs = 0
        role!.bloqueJusqua = 0
        await ecrireInstallation(q, i!)
      }
      const exp = maintenant + DUREES[corps.role as Role]
      return ok({ jeton: signer({ r: corps.role, g: role!.gen, exp }, i!.secret), cle: role!.cle, expire: exp })
    }

    case 'GET session': {
      const j = session(i, entetes)
      return ok({ role: j.r, expire: j.exp, etablissement: i!.etablissement })
    }

    case 'PUT role': {
      session(i, entetes, 'gestion')
      if (!estRole(corps.role)) refuser(400, 'Profil inconnu.')
      const r = corps.role as Role
      const avant = i!.roles[r]
      if (corps.secret === null) {
        if (r !== 'pp') refuser(400, 'Seule la délégation aux professeurs principaux peut être désactivée.')
        i!.roles.pp = null
      } else {
        i!.roles[r] = stocker(roleSecret(corps.secret), (avant?.gen ?? 0) + 1)
      }
      await ecrireInstallation(q, i!)
      return ok(etatPublic(i))
    }

    case 'PUT etablissement': {
      session(i, entetes, 'gestion')
      if (!chaine(corps.etablissement, 120)) refuser(400, "Nom de l'établissement manquant.")
      i!.etablissement = corps.etablissement.trim()
      await ecrireInstallation(q, i!)
      return ok(etatPublic(i))
    }

    case 'POST saisies-lire': {
      // Professeur : toutes les saisies du jour (remarques des collègues) ou son propre historique récent.
      // Direction et PP délégués : n'importe quelle période (synthèses).
      const j = session(i, entetes)
      const { date, prof, depuis, jusqua } = corps
      if (date !== undefined) {
        if (!estDate(date)) refuser(400, 'Date invalide.')
        if (j.r === 'prof' && date !== aujourdhuiParis()) refuser(403, "Les professeurs ne consultent que les saisies du jour.")
        return ok({ saisies: await q(`SELECT id, jour, prof_id, eleve_id, donnees FROM saisies WHERE jour = $1`, [date]) })
      }
      if (!estDate(depuis) || (jusqua !== undefined && !estDate(jusqua))) refuser(400, 'Période invalide.')
      if (j.r === 'prof') {
        if (!estId(prof)) refuser(400, 'Professeur manquant.')
        if (depuis < ilYa(HISTORIQUE_PROF_JOURS)) refuser(403, 'Historique limité aux derniers mois.')
      }
      if (prof !== undefined && !estId(prof)) refuser(400, 'Professeur invalide.')
      if (corps.eleve !== undefined && (j.r === 'prof' || !estId(corps.eleve))) refuser(400, 'Élève invalide.')
      const fin = jusqua ?? '9999-12-31'
      const lignes = prof
        ? await q(`SELECT id, jour, prof_id, eleve_id, donnees FROM saisies WHERE prof_id = $1 AND jour >= $2 AND jour <= $3 ORDER BY jour`, [prof, depuis, fin])
        : corps.eleve
          ? await q(`SELECT id, jour, prof_id, eleve_id, donnees FROM saisies WHERE eleve_id = $1 AND jour >= $2 AND jour <= $3 ORDER BY jour`, [corps.eleve, depuis, fin])
          : await q(`SELECT id, jour, prof_id, eleve_id, donnees FROM saisies WHERE jour >= $1 AND jour <= $2 ORDER BY jour`, [depuis, fin])
      return ok({ saisies: lignes })
    }

    case 'PUT saisie': {
      // Saisie (ou correction) du jour uniquement : pas de retour sur les jours précédents.
      session(i, entetes, 'prof')
      const { id, date, profId, eleveId, donnees } = corps
      if (!estId(id) || !estId(profId) || !estId(eleveId)) refuser(400, 'Saisie invalide.')
      if (!chaine(donnees, MAX_SAISIE)) refuser(413, 'Saisie trop volumineuse.')
      if (date !== aujourdhuiParis()) refuser(403, "La saisie n'est possible que pour la journée en cours.")
      const r = await q(
        `INSERT INTO saisies (id, jour, prof_id, eleve_id, donnees) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE SET donnees = EXCLUDED.donnees, modifie_le = now()
         WHERE saisies.jour = EXCLUDED.jour AND saisies.prof_id = EXCLUDED.prof_id AND saisies.eleve_id = EXCLUDED.eleve_id
         RETURNING id`,
        [id, date, profId, eleveId, donnees]
      )
      if (!r.length) refuser(403, 'Cette saisie ne peut plus être modifiée.')
      return ok()
    }

    case 'POST saisie-supprimer': {
      session(i, entetes, 'prof')
      if (!estId(corps.id)) refuser(400, 'Saisie invalide.')
      const r = await q(`DELETE FROM saisies WHERE id = $1 AND jour = $2 RETURNING id`, [corps.id, aujourdhuiParis()])
      if (!r.length) refuser(403, 'Seules les saisies du jour peuvent être effacées.')
      return ok()
    }

    case 'GET bilan-donnees': {
      // ce que la purge effacera
      session(i, entetes, 'gestion')
      const [l] = await q(`SELECT count(*)::int AS n, min(jour) AS debut, max(jour) AS fin FROM saisies`)
      return ok({ saisies: l.n, debut: l.debut, fin: l.fin })
    }

    case 'POST purge': {
      // Fin d'année : efface toutes les saisies et toutes les fiches (l'emploi du temps et les mots de passe restent).
      session(i, entetes, 'gestion')
      if (corps.confirmation !== 'PURGER') refuser(400, 'Confirmation manquante.')
      const r = await q(`DELETE FROM saisies RETURNING id`)
      await q(`DELETE FROM blocs WHERE nom = 'fiches'`)
      return ok({ saisies: r.length })
    }

    case 'POST recuperation': {
      if (!i) refuser(409, "L'application n'est pas encore initialisée.")
      if (!chaine(corps.preuve, 100) || !egal(empreinte(corps.preuve), i!.preuveEmpreinte)) refuser(401, 'Clé de secours incorrecte.')
      i!.roles.gestion = stocker(roleSecret(corps.gestion), (i!.roles.gestion?.gen ?? 0) + 1)
      await ecrireInstallation(q, i!)
      return ok()
    }
  }
  return { statut: 404, corps: { erreur: 'Route inconnue.' } }
}
