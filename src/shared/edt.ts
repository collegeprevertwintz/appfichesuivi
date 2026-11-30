/**
 * Emploi du temps (export « cours » de MBN / Skolengo-Kosmos) : types, calendrier des semaines A/B,
 * vacances, créneaux et cours actifs un jour donné.
 * Repris du module « Plannings EDT » de PerdirNote (sans la partie planning).
 */
export type FrequenceEdt = 'H' | 'A' | 'B'
export type SemaineAB = 'A' | 'B'

export interface CoursEdt {
  id: string
  matiere: string
  /** classes concernées (plusieurs pour un groupe aligné : LV, options…) */
  classes: string[]
  groupe: string | null
  enseignants: string[]
  dureeMin: number
  /** 'annee' | 'S1' | 'S2' | autre libellé (période particulière : traitée comme toute l'année) */
  periode: string
  frequence: FrequenceEdt
  /** 1 = lundi … 5 = vendredi (6 = samedi) */
  jour: number
  /** HH:MM */
  debut: string
  salle: string | null
  effectif: number | null
  aligne: boolean
}

export interface Vacances {
  libelle: string
  /** premier jour sans cours (AAAA-MM-JJ) */
  debut: string
  /** dernier jour sans cours */
  fin: string
}

export interface ReglagesEdt {
  /** lundi d'une semaine A de référence (semaine 36 = A) */
  lundiReferenceA: string
  /** dernier jour du semestre 1 (cours « Semestre 1 » / « Semestre 2 ») */
  finS1: string
  vacances: Vacances[]
  feries: { date: string; libelle: string }[]
  /** durée d'une « heure » de cours en minutes */
  dureeCreneau: number
}

/** Calendrier 2026-2027, zone B (Strasbourg), avec les deux fériés d'Alsace-Moselle. Modifiable dans les réglages. */
export const REGLAGES_EDT_DEFAUT: ReglagesEdt = {
  lundiReferenceA: '2026-08-31',
  finS1: '2027-01-24',
  dureeCreneau: 55,
  vacances: [
    { libelle: 'Toussaint', debut: '2026-10-17', fin: '2026-11-01' },
    { libelle: 'Noël', debut: '2026-12-19', fin: '2027-01-03' },
    { libelle: 'Hiver', debut: '2027-02-20', fin: '2027-03-07' },
    { libelle: 'Printemps', debut: '2027-04-17', fin: '2027-05-02' },
    { libelle: "Pont de l'Ascension", debut: '2027-05-06', fin: '2027-05-09' },
    { libelle: 'Été', debut: '2027-07-03', fin: '2027-08-31' }
  ],
  feries: [
    { date: '2026-11-11', libelle: 'Armistice' },
    { date: '2027-03-26', libelle: 'Vendredi saint (Alsace-Moselle)' },
    { date: '2027-03-29', libelle: 'Lundi de Pâques' },
    { date: '2027-05-17', libelle: 'Lundi de Pentecôte' }
  ]
}

export const JOURS_EDT = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

// ------------------------------------------------------------------ dates

const versDate = (iso: string) => new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))))
const versIso = (d: Date) => d.toISOString().slice(0, 10)

export function ajouterJours(iso: string, n: number): string {
  const d = versDate(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return versIso(d)
}

/** 1 = lundi … 7 = dimanche */
export function jourSemaine(iso: string): number {
  const j = versDate(iso).getUTCDay()
  return j === 0 ? 7 : j
}

export function lundiDe(iso: string): string {
  return ajouterJours(iso, 1 - jourSemaine(iso))
}

/** Lundi de la semaine ISO n d'une année. */
export function lundiSemaineIso(annee: number, semaine: number): string {
  const j4 = `${annee}-01-04`
  return ajouterJours(lundiDe(j4), (semaine - 1) * 7)
}

export function semaineIso(iso: string): number {
  const jeudi = ajouterJours(iso, 4 - jourSemaine(iso))
  const debutAn = `${jeudi.slice(0, 4)}-01-01`
  return Math.floor((versDate(jeudi).getTime() - versDate(debutAn).getTime()) / 86400000 / 7) + 1
}

/** Semaine A ou B d'après la semaine de référence (alternance continue, vacances comprises), sauf réglage particulier. */
export function semaineAB(iso: string, r: Pick<ReglagesEdt, 'lundiReferenceA'>, particulier?: Record<string, SemaineAB>): SemaineAB {
  const lundi = lundiDe(iso)
  if (particulier?.[lundi]) return particulier[lundi]
  const ecart = Math.round((versDate(lundi).getTime() - versDate(lundiDe(r.lundiReferenceA)).getTime()) / 86400000 / 7)
  return ((ecart % 2) + 2) % 2 === 0 ? 'A' : 'B'
}

/** Raison pour laquelle une date n'a pas cours (null = jour de cours). */
export function jourSansCours(iso: string, r: Pick<ReglagesEdt, 'vacances' | 'feries'>): string | null {
  const j = jourSemaine(iso)
  if (j >= 6) return 'week-end'
  const f = r.feries.find((x) => x.date === iso)
  if (f) return f.libelle
  const v = r.vacances.find((x) => iso >= x.debut && iso <= x.fin)
  return v ? `vacances (${v.libelle})` : null
}

export const dateCourte = (iso: string) => `${JOURS_EDT[jourSemaine(iso)]} ${Number(iso.slice(8, 10))}/${iso.slice(5, 7)}`

// ------------------------------------------------------------------ créneaux

export const enMinutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
export const enHeure = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export interface Creneau {
  debut: string
  fin: string
}

/** Créneaux de la journée, déduits des heures de début des cours importés. */
export function creneauxDe(cours: Pick<CoursEdt, 'debut'>[], dureeCreneau = 55): Creneau[] {
  return [...new Set(cours.map((c) => c.debut))].sort().map((d) => ({ debut: d, fin: enHeure(enMinutes(d) + dureeCreneau) }))
}

/** Deux créneaux s'enchaînent (récréation comprise, pas de pause méridienne). */
export function contigus(a: Creneau, b: Creneau): boolean {
  return enMinutes(b.debut) - enMinutes(a.fin) <= 20
}

export const nbCreneaux = (dureeMin: number) => Math.max(1, Math.round(dureeMin / 60))

/** Indices des créneaux occupés par un cours. */
export function creneauxDuCours(c: Pick<CoursEdt, 'debut' | 'dureeMin'>, creneaux: Creneau[]): number[] {
  const i = creneaux.findIndex((x) => x.debut === c.debut)
  if (i < 0) return []
  return Array.from({ length: nbCreneaux(c.dureeMin) }, (_, k) => i + k).filter((k) => k < creneaux.length)
}

// ------------------------------------------------------------------ cours d'un jour

export function coursActif(c: CoursEdt, iso: string, ab: SemaineAB, r: Pick<ReglagesEdt, 'finS1'>): boolean {
  if (c.jour !== jourSemaine(iso)) return false
  if (c.frequence !== 'H' && c.frequence !== ab) return false
  if (c.periode === 'S1' && iso > r.finS1) return false
  if (c.periode === 'S2' && iso <= r.finS1) return false
  return true
}

/** Classe → ses cours (classe entière, groupe, ou groupe aligné sur plusieurs classes). */
export function coursDeClasse(cours: CoursEdt[], classe: string): CoursEdt[] {
  return cours.filter((c) => c.classes.includes(classe))
}

export const classeEntiere = (c: CoursEdt) => c.classes.length === 1 && !c.groupe

/** « Heure de Vie de Classe » : le cours tenu par le professeur principal avec sa classe. */
export const estVieDeClasse = (c: Pick<CoursEdt, 'matiere'>) => {
  const m = nomNormalise(c.matiere)
  return m.includes('VIE DE CLASSE') || m === 'HVC'
}


/** Professeur principal d'une classe d'après l'heure de vie de classe de l'export. */
export function profPrincipalDe(cours: CoursEdt[], classe: string): string | null {
  return cours.find((c) => c.classes.includes(classe) && estVieDeClasse(c) && c.enseignants.length)?.enseignants[0] ?? null
}

/** Normalisation d'un nom pour rapprocher « GOEPFERT ANNE SOPHIE » et « Goepfert Anne-Sophie ». */
export function nomNormalise(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
}
