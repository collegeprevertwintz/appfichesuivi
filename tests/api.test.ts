import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Requete } from '../api/_lib/db'
import { aujourdhuiParis, traiter } from '../api/_lib/routes'
import { chiffrer, dechiffrer, deriver, desenvelopper, envelopper, nouveauSel, nouvelleCle, preuveDeCle } from '../src/shared/crypto'
import type { Role } from '../src/shared/types'

const TOURS = 100_000

async function role(mdp: string, cle: CryptoKey) {
  const sel = nouveauSel()
  const d = await deriver(mdp, sel, TOURS)
  return { sel, iterations: TOURS, auth: d.auth, cle: await envelopper(cle, d.kek) }
}

let q: Requete
let cle: CryptoKey
const appel = async (m: string, route: string, corps?: unknown, jeton?: string) =>
  traiter(q, m, route, corps, { authorization: jeton ? `Bearer ${jeton}` : undefined })

async function connexion(r: Role, mdp: string) {
  const etat = (await appel('GET', 'etat')).corps as any
  const d = await deriver(mdp, etat.roles[r].sel, etat.roles[r].iterations)
  return { rep: await appel('POST', 'connexion', { role: r, auth: d.auth }), kek: d.kek }
}

beforeEach(async () => {
  const db = new PGlite()
  q = async (t, p = []) => (await db.query(t, p as any[])).rows as any[]
  cle = await nouvelleCle()
  const r = await appel('POST', 'initialiser', {
    etablissement: 'Collège Test',
    roles: { gestion: await role('direction-secrete', cle), prof: await role('profs2026', cle), pp: null },
    preuve: await preuveDeCle(cle)
  })
  expect(r.statut).toBe(200)
})

describe('API', () => {
  it("état public : sels seulement, PP inactif, pas de seconde initialisation", async () => {
    const e = (await appel('GET', 'etat')).corps as any
    expect(e).toMatchObject({ initialise: true, etablissement: 'Collège Test', roles: { pp: { actif: false }, prof: { actif: true } } })
    expect(JSON.stringify(e)).not.toMatch(/auth|cle/)
    const r = await appel('POST', 'initialiser', { etablissement: 'X', roles: {}, preuve: 'x' })
    expect(r.statut).toBe(409)
  })

  it('connexion : la clé reçue se rouvre avec le mot de passe ; mauvais mot de passe refusé puis blocage', async () => {
    const { rep, kek } = await connexion('prof', 'profs2026')
    expect(rep.statut).toBe(200)
    const k = await desenvelopper((rep.corps as any).cle, kek)
    expect(await dechiffrer(k, await chiffrer(cle, 'ok', 'x'), 'x')).toBe('ok')
    for (let i = 0; i < 5; i++) expect((await connexion('prof', 'faux')).rep.statut).toBe(401)
    const bloque = await connexion('prof', 'profs2026')
    expect(bloque.rep.statut).toBe(429)
    expect((await appel('POST', 'connexion', { role: 'pp', auth: 'x' })).statut).toBe(403)
  })

  it('référentiel : lecture pour tous, écriture direction seulement, versions', async () => {
    const prof = ((await connexion('prof', 'profs2026')).rep.corps as any).jeton
    const dir = ((await connexion('gestion', 'direction-secrete')).rep.corps as any).jeton
    expect((await appel('GET', 'referentiel', undefined, prof)).corps).toEqual({ version: 0, donnees: null })
    expect((await appel('GET', 'referentiel')).statut).toBe(401)
    expect((await appel('PUT', 'referentiel', { version: 0, donnees: 'abc' }, prof)).statut).toBe(403)
    expect((await appel('PUT', 'referentiel', { version: 0, donnees: 'abc' }, dir)).corps).toEqual({ version: 1 })
    expect((await appel('PUT', 'referentiel', { version: 0, donnees: 'def' }, dir)).statut).toBe(409)
    expect((await appel('PUT', 'referentiel', { version: 1, donnees: 'def' }, dir)).corps).toEqual({ version: 2 })
    expect((await appel('GET', 'referentiel', undefined, prof)).corps).toEqual({ version: 2, donnees: 'def' })
  })

  it('changer un mot de passe ferme les sessions de ce profil ; délégation PP activable et désactivable', async () => {
    const prof = ((await connexion('prof', 'profs2026')).rep.corps as any).jeton
    const dir = ((await connexion('gestion', 'direction-secrete')).rep.corps as any).jeton
    expect((await appel('PUT', 'role', { role: 'prof', secret: await role('nouveau-prof', cle) }, dir)).statut).toBe(200)
    expect((await appel('GET', 'session', undefined, prof)).statut).toBe(401)
    expect((await connexion('prof', 'nouveau-prof')).rep.statut).toBe(200)
    expect((await appel('GET', 'session', undefined, dir)).statut).toBe(200)
    await appel('PUT', 'role', { role: 'pp', secret: await role('delegues-pp', cle) }, dir)
    const pp = ((await connexion('pp', 'delegues-pp')).rep.corps as any).jeton
    expect((await appel('GET', 'session', undefined, pp)).corps).toMatchObject({ role: 'pp' })
    expect((await appel('PUT', 'role', { role: 'pp', secret: null }, dir)).statut).toBe(200)
    expect((await appel('GET', 'session', undefined, pp)).statut).toBe(401)
    expect((await appel('PUT', 'role', { role: 'prof', secret: null }, dir)).statut).toBe(400)
  })

  it('jeton falsifié refusé', async () => {
    const prof = ((await connexion('prof', 'profs2026')).rep.corps as any).jeton as string
    const [corps, sig] = prof.split('.')
    const faux = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(corps, 'base64url').toString()), r: 'gestion' })).toString('base64url')
    expect((await appel('PUT', 'referentiel', { version: 0, donnees: 'x' }, `${faux}.${sig}`)).statut).toBe(401)
  })

  it('récupération avec la clé de secours', async () => {
    const autre = await nouvelleCle()
    expect((await appel('POST', 'recuperation', { preuve: await preuveDeCle(autre), gestion: await role('x'.repeat(12), autre) })).statut).toBe(401)
    expect((await appel('POST', 'recuperation', { preuve: await preuveDeCle(cle), gestion: await role('nouvelle-direction', cle) })).statut).toBe(200)
    expect((await connexion('gestion', 'direction-secrete')).rep.statut).toBe(401)
    expect((await connexion('gestion', 'nouvelle-direction')).rep.statut).toBe(200)
  })

  it('fiches : écriture direction et PP délégués, pas les professeurs', async () => {
    const dir = ((await connexion('gestion', 'direction-secrete')).rep.corps as any).jeton
    await appel('PUT', 'role', { role: 'pp', secret: await role('delegues-pp', cle) }, dir)
    const pp = ((await connexion('pp', 'delegues-pp')).rep.corps as any).jeton
    const prof = ((await connexion('prof', 'profs2026')).rep.corps as any).jeton
    expect((await appel('PUT', 'fiches', { version: 0, donnees: 'f1' }, prof)).statut).toBe(403)
    expect((await appel('PUT', 'fiches', { version: 0, donnees: 'f1' }, pp)).corps).toEqual({ version: 1 })
    expect((await appel('PUT', 'fiches', { version: 1, donnees: 'f2' }, dir)).corps).toEqual({ version: 2 })
    expect((await appel('PUT', 'referentiel', { version: 0, donnees: 'r' }, pp)).statut).toBe(403)
    expect((await appel('GET', 'fiches', undefined, prof)).corps).toEqual({ version: 2, donnees: 'f2' })
    expect((await appel('GET', 'inconnu', undefined, prof)).statut).toBe(404)
  })

  it('étiquettes : réglées par la direction seulement, lues par tous', async () => {
    const dir = ((await connexion('gestion', 'direction-secrete')).rep.corps as any).jeton
    await appel('PUT', 'role', { role: 'pp', secret: await role('delegues-pp', cle) }, dir)
    const pp = ((await connexion('pp', 'delegues-pp')).rep.corps as any).jeton
    const prof = ((await connexion('prof', 'profs2026')).rep.corps as any).jeton
    expect((await appel('GET', 'etiquettes', undefined, prof)).corps).toEqual({ version: 0, donnees: null })
    expect((await appel('PUT', 'etiquettes', { version: 0, donnees: 'e1' }, prof)).statut).toBe(403)
    expect((await appel('PUT', 'etiquettes', { version: 0, donnees: 'e1' }, pp)).statut).toBe(403)
    expect((await appel('PUT', 'etiquettes', { version: 0, donnees: 'e1' }, dir)).corps).toEqual({ version: 1 })
    expect((await appel('GET', 'etiquettes', undefined, prof)).corps).toEqual({ version: 1, donnees: 'e1' })
  })

  it("saisies : les professeurs n'écrivent que le jour même ; lecture du jour, de leur historique, et tout pour la direction", async () => {
    const prof = ((await connexion('prof', 'profs2026')).rep.corps as any).jeton
    const dir = ((await connexion('gestion', 'direction-secrete')).rep.corps as any).jeton
    const jour = aujourdhuiParis()
    const hier = aujourdhuiParis(new Date(Date.now() - 86400000))
    const s = { id: 'a1', date: jour, profId: 'p1', eleveId: 'e1', donnees: 'chiffre' }
    expect((await appel('PUT', 'saisie', s, prof)).statut).toBe(200)
    expect((await appel('PUT', 'saisie', { ...s, donnees: 'corrige' }, prof)).statut).toBe(200)
    expect((await appel('PUT', 'saisie', { ...s, id: 'a2', date: hier }, prof)).statut).toBe(403)
    expect((await appel('PUT', 'saisie', { ...s, profId: 'p2' }, prof)).statut).toBe(403) // ligne d'un autre professeur
    expect((await appel('PUT', 'saisie', s, dir)).statut).toBe(403)
    expect((await appel('PUT', 'saisie', { ...s, id: "a'; DROP" }, prof)).statut).toBe(400)
    await appel('PUT', 'saisie', { ...s, id: 'b1', profId: 'p2', eleveId: 'e1' }, prof)

    const duJour = (await appel('POST', 'saisies-lire', { date: jour }, prof)).corps as any
    expect(duJour.saisies.map((x: any) => [x.id, x.donnees])).toEqual([['a1', 'corrige'], ['b1', 'chiffre']])
    expect((await appel('POST', 'saisies-lire', { date: hier }, prof)).statut).toBe(403)
    expect(((await appel('POST', 'saisies-lire', { prof: 'p1', depuis: hier }, prof)).corps as any).saisies).toHaveLength(1)
    expect((await appel('POST', 'saisies-lire', { depuis: hier }, prof)).statut).toBe(400)
    expect((await appel('POST', 'saisies-lire', { prof: 'p1', depuis: '2020-01-01' }, prof)).statut).toBe(403)
    expect(((await appel('POST', 'saisies-lire', { depuis: '2020-01-01', jusqua: jour }, dir)).corps as any).saisies).toHaveLength(2)
    expect((await appel('POST', 'saisies-lire', { date: jour })).statut).toBe(401)

    expect((await appel('POST', 'saisie-supprimer', { id: 'a1' }, prof)).statut).toBe(200)
    expect((await appel('POST', 'saisie-supprimer', { id: 'a1' }, prof)).statut).toBe(403)
  })

  it("direction : saisies d'un élève, comptage et purge de fin d'année", async () => {
    const prof = ((await connexion('prof', 'profs2026')).rep.corps as any).jeton
    const dir = ((await connexion('gestion', 'direction-secrete')).rep.corps as any).jeton
    await appel('PUT', 'role', { role: 'pp', secret: await role('delegues-pp', cle) }, dir)
    const pp = ((await connexion('pp', 'delegues-pp')).rep.corps as any).jeton
    const jour = aujourdhuiParis()
    await appel('PUT', 'saisie', { id: 'a', date: jour, profId: 'p1', eleveId: 'e1', donnees: 'x' }, prof)
    await appel('PUT', 'saisie', { id: 'b', date: jour, profId: 'p1', eleveId: 'e2', donnees: 'y' }, prof)
    await appel('PUT', 'fiches', { version: 0, donnees: 'f' }, dir)
    expect(((await appel('POST', 'saisies-lire', { eleve: 'e1', depuis: '2020-01-01' }, pp)).corps as any).saisies.map((x: any) => x.id)).toEqual(['a'])
    expect((await appel('POST', 'saisies-lire', { eleve: 'e1', depuis: jour }, prof)).statut).toBe(400)
    expect((await appel('GET', 'bilan-donnees', undefined, pp)).statut).toBe(403)
    expect((await appel('GET', 'bilan-donnees', undefined, dir)).corps).toEqual({ saisies: 2, debut: jour, fin: jour })
    expect((await appel('POST', 'purge', {}, dir)).statut).toBe(400)
    expect((await appel('POST', 'purge', { confirmation: 'PURGER' }, pp)).statut).toBe(403)
    expect((await appel('POST', 'purge', { confirmation: 'PURGER' }, dir)).corps).toEqual({ saisies: 2 })
    expect((await appel('GET', 'fiches', undefined, dir)).corps).toEqual({ version: 0, donnees: null })
    expect((await appel('PUT', 'fiches', { version: 0, donnees: 'nouvelle année' }, dir)).corps).toEqual({ version: 1 })
  })
})
