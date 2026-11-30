/** Fiches de suivi : un élève suivi, les professeurs qui le complètent, un objectif facultatif. */
import { coursDeLEleve, type CoursEdt } from './edt'
import type { EleveRef, Referentiel, Role } from './types'

export interface Fiche {
  id: string
  eleveId: string
  /** professeurs qui complètent la fiche (ProfRef.id) */
  profs: string[]
  /** objectif ou consigne affichée aux professeurs (facultatif) */
  objectif: string
  /** AAAA-MM-JJ */
  debut: string
  /** AAAA-MM-JJ ; null = en cours */
  fin: string | null
  creeLe: string
  creePar: Role
  modifieLe: string
}

export interface Fiches {
  version: 1
  fiches: Fiche[]
}

export const fichesVides = (): Fiches => ({ version: 1, fiches: [] })

export const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })

/** La fiche peut être complétée ce jour-là (le jour de clôture compris). */
export const ficheActive = (f: Fiche, jour = aujourdhui()) => f.debut <= jour && (!f.fin || f.fin >= jour)

/** La fiche figure dans la liste « en cours » (pas encore close ; une fiche close aujourd'hui passe dans « closes »). */
export const ficheEnCours = (f: Fiche, jour = aujourdhui()) => !f.fin || f.fin > jour

/** Professeurs d'un élève d'après l'emploi du temps, avec leurs cours hebdomadaires communs. */
export function equipeDeLEleve(e: EleveRef, ref: Referentiel, semaine: number): { profId: string; cours: CoursEdt[] }[] {
  const parProf = new Map<string, CoursEdt[]>()
  for (const c of coursDeLEleve(e, ref.cours, semaine)) for (const p of c.enseignants) parProf.set(p, [...(parProf.get(p) ?? []), c])
  const nom = (id: string) => ref.profs.find((p) => p.id === id)?.libelle ?? ''
  return [...parProf.entries()].map(([profId, cours]) => ({ profId, cours })).sort((a, b) => nom(a.profId).localeCompare(nom(b.profId), 'fr'))
}
