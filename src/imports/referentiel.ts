/**
 * Construction du référentiel de l'établissement à partir des imports.
 * Chaque import remplace sa partie (élèves, nomenclature ou emploi du temps) en gardant les identifiants internes
 * déjà attribués : les fiches et les saisies restent rattachées au bon élève ou au bon professeur après un nouvel import.
 */
import { REGLAGES_EDT_DEFAUT, nomNormalise, type CoursEdt } from '../shared/edt'
import type { EleveRef, ProfRef, Referentiel } from '../shared/types'
import { lireExportCours } from './edtMbn'
import type { EleveLu, NomenclatureLue, SiecleLu } from './siecle'

const nouvelId = () => crypto.randomUUID()
const maintenant = () => new Date().toISOString()
const trier = (l: string[]) => [...new Set(l)].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))

export function referentielVide(): Referentiel {
  return { version: 1, uai: null, annee: null, imports: {}, eleves: [], profs: [], cours: [], classes: [], mefs: {}, reglages: { ...REGLAGES_EDT_DEFAUT } }
}

/** « DUPONT JEAN-MARC » → « Dupont Jean-Marc » ; « DE LA FONTAINE MARIE » → « De La Fontaine Marie ». */
export function nomAffiche(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, l: string) => sep + l.toUpperCase())
}

function classes(ref: Pick<Referentiel, 'eleves' | 'cours'>): string[] {
  return trier([...ref.eleves.map((e) => e.classe).filter((c): c is string => !!c), ...ref.cours.flatMap((c) => c.classes)])
}

function formation(mef: string | null, mefs: Record<string, string>): string | null {
  return mef ? (mefs[mef] ?? null) : null
}

export function appliquerEleves(ref: Referentiel, lu: Extract<SiecleLu, { type: 'siecle_eleves' }>, fichier: string): Referentiel {
  const avant = new Map(ref.eleves.map((e) => [e.siecleId, e]))
  const actifs = lu.eleves.filter((e: EleveLu) => e.division)
  const eleves: EleveRef[] = actifs
    .map((e) => ({
      id: avant.get(e.siecleId)?.id ?? nouvelId(),
      siecleId: e.siecleId,
      nom: e.nom,
      prenom: e.prenom,
      classe: e.division,
      sexe: e.sexe,
      dateNaissance: e.dateNaissance,
      // code MEF tant que la nomenclature n'est pas importée, libellé ensuite
      formation: e.mef ? (formation(e.mef, ref.mefs) ?? e.mef) : null
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))
  const sansClasse = lu.eleves.length - actifs.length
  const r: Referentiel = {
    ...ref,
    uai: lu.entete.uai ?? ref.uai,
    annee: lu.entete.annee ?? ref.annee,
    eleves,
    imports: {
      ...ref.imports,
      eleves: {
        fichier,
        le: maintenant(),
        dateExport: lu.entete.dateExport,
        avertissements: sansClasse ? [`${sansClasse} élève(s) sans classe ou inactif(s) : ignoré(s).`] : []
      }
    }
  }
  r.classes = classes(r)
  return r
}

export function appliquerNomenclature(ref: Referentiel, n: NomenclatureLue, fichier: string, dateExport: string | null): Referentiel {
  const mefs = { ...ref.mefs, ...n.mefs }
  return {
    ...ref,
    mefs,
    eleves: ref.eleves.map((e) => ({ ...e, formation: e.formation && mefs[e.formation] ? mefs[e.formation] : e.formation })),
    imports: { ...ref.imports, nomenclature: { fichier, le: maintenant(), dateExport, avertissements: [] } }
  }
}

export function appliquerEdt(ref: Referentiel, octets: Uint8Array, fichier: string): Referentiel {
  const { cours: lus, avertissements } = lireExportCours(octets)
  const cours: CoursEdt[] = lus.map((c) => ({ ...c, id: nouvelId() }))
  const avant = new Map(ref.profs.map((p) => [nomNormalise(p.nomEdt), p]))
  const parProf = new Map<string, CoursEdt[]>()
  for (const c of cours) for (const e of c.enseignants) parProf.set(e, [...(parProf.get(e) ?? []), c])
  const profs: ProfRef[] = [...parProf.entries()]
    .map(([nomEdt, l]) => ({
      id: avant.get(nomNormalise(nomEdt))?.id ?? nouvelId(),
      nomEdt,
      nom: nomAffiche(nomEdt),
      matieres: trier(l.map((c) => c.matiere)),
      classes: trier(l.flatMap((c) => c.classes))
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  const r: Referentiel = { ...ref, cours, profs, imports: { ...ref.imports, edt: { fichier, le: maintenant(), avertissements } } }
  r.classes = classes(r)
  return r
}

/** Incohérences entre les imports, à signaler (sans bloquer). */
export function controles(ref: Referentiel): string[] {
  if (!ref.eleves.length || !ref.cours.length) return []
  const siecle = new Set(ref.eleves.map((e) => e.classe).filter(Boolean))
  const edt = new Set(ref.cours.flatMap((c) => c.classes))
  const r: string[] = []
  const absentesEdt = [...siecle].filter((c) => !edt.has(c!))
  const absentesSiecle = [...edt].filter((c) => !siecle.has(c))
  if (absentesEdt.length) r.push(`Classes sans emploi du temps : ${trier(absentesEdt as string[]).join(', ')}.`)
  if (absentesSiecle.length) r.push(`Classes de l'emploi du temps sans élèves dans SIECLE : ${trier(absentesSiecle).join(', ')}.`)
  return r
}

export interface Resume {
  eleves: number
  classes: number
  profs: number
  cours: number
}

export const resume = (ref: Referentiel): Resume => ({ eleves: ref.eleves.length, classes: ref.classes.length, profs: ref.profs.length, cours: ref.cours.length })
