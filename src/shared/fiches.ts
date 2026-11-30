/** Fiches de suivi : un élève suivi, les professeurs qui le complètent, un objectif facultatif. */
import { coursDeLEleve, enMinutes, indexSemaine, participe, seancesDuJour, type CoursEdt, type SeanceDuJour } from './edt'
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

// ------------------------------------------------------------------ côté professeur

/** Cours du professeur ce jour-là (annulations, vacances et séances exceptionnelles compris). */
export function seancesDuProf(jour: string, profId: string, ref: Referentiel): SeanceDuJour[] {
  if (!ref.calendrier) return []
  return seancesDuJour(jour, ref.cours, ref.seances, ref.calendrier).filter((s) => s.enseignants.includes(profId))
}

/** Marge avant le début du cours pendant laquelle il est déjà proposé (minutes). */
export const AVANCE = 15

/**
 * Cours à proposer à l'ouverture : celui en cours, sinon le dernier commencé (rattrapage en fin d'heure),
 * sinon le prochain s'il commence bientôt.
 */
export function seanceCourante(seances: SeanceDuJour[], minutes: number): SeanceDuJour | null {
  const commencees = seances.filter((s) => enMinutes(s.debut) - AVANCE <= minutes)
  const enCours = commencees.filter((s) => minutes < enMinutes(s.fin))
  return enCours.at(-1) ?? commencees.at(-1) ?? null
}

/**
 * Cours ouvert par défaut. Le cours en cours s'il a des élèves suivis ; sinon (entre deux cours, en fin de journée,
 * ou cours sans élève suivi) le dernier cours commencé où il reste des élèves à noter, puis le dernier avec des élèves suivis.
 */
export function seanceAProposer(seances: SeanceDuJour[], minutes: number, suivis: (s: SeanceDuJour) => { total: number; faits: number }): SeanceDuJour | null {
  const commencees = seances.filter((s) => enMinutes(s.debut) - AVANCE <= minutes)
  const enCours = commencees.filter((s) => minutes < enMinutes(s.fin)).at(-1)
  if (enCours && suivis(enCours).total) return enCours
  const passees = [...commencees].reverse()
  return (
    passees.find((s) => { const x = suivis(s); return x.faits < x.total }) ??
    passees.find((s) => suivis(s).total > 0) ??
    enCours ??
    passees[0] ??
    null
  )
}

/** Libellé court du public d'un cours : « 6E1 », « 6E1, 6E2 · groupe ALL ». */
export function publicDe(s: Pick<SeanceDuJour, 'classes' | 'groupes'>): string {
  return [s.classes.join(', '), s.groupes.length ? s.groupes.join(', ') : ''].filter(Boolean).join(' · ')
}

/**
 * Fiches à compléter pendant un cours : élèves suivis présents (groupes et aménagements compris)
 * dont la fiche désigne ce professeur. Pour une séance ponctuelle (remplacement, séance exceptionnelle),
 * toutes les fiches des élèves présents sont proposées.
 */
export function fichesDeLaSeance(seance: SeanceDuJour, profId: string, ref: Referentiel, fiches: Fiche[], jour: string): { fiche: Fiche; eleve: EleveRef }[] {
  const semaine = ref.calendrier ? indexSemaine(jour, ref.calendrier) : 0
  const eleves = new Map(ref.eleves.map((e) => [e.id, e]))
  return fiches
    .filter((f) => ficheActive(f, jour) && (f.profs.includes(profId) || !seance.coursId))
    .map((fiche) => ({ fiche, eleve: eleves.get(fiche.eleveId)! }))
    .filter((x) => x.eleve && participe(x.eleve, seance, semaine))
    .sort((a, b) => a.eleve.nom.localeCompare(b.eleve.nom, 'fr') || a.eleve.prenom.localeCompare(b.eleve.prenom, 'fr'))
}

/** Fiches actives d'une classe (choix manuel quand l'emploi du temps n'est pas à jour). */
export function fichesDeLaClasse(classe: string, ref: Referentiel, fiches: Fiche[], jour: string): { fiche: Fiche; eleve: EleveRef }[] {
  const eleves = new Map(ref.eleves.map((e) => [e.id, e]))
  return fiches
    .filter((f) => ficheActive(f, jour) && eleves.get(f.eleveId)?.classe === classe)
    .map((fiche) => ({ fiche, eleve: eleves.get(fiche.eleveId)! }))
    .sort((a, b) => a.eleve.nom.localeCompare(b.eleve.nom, 'fr') || a.eleve.prenom.localeCompare(b.eleve.prenom, 'fr'))
}
