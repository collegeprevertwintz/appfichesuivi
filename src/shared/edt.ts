/**
 * Emploi du temps issu de l'export XML de MBN (EMP-Kosmos, « scheduleExport ») : cours hebdomadaires avec leurs
 * semaines de présence, séances exceptionnelles datées, groupes, élèves et calendrier de l'année.
 * Ces fonctions servent à retrouver « le cours en cours » et la liste exacte des élèves présents.
 */

export interface CoursEdt {
  /** « c<id Kosmos> » */
  id: string
  matiere: string
  /** classes concernées : directement, ou via les élèves des groupes */
  classes: string[]
  groupes: string[]
  /** identifiants internes des professeurs (ProfRef.id) */
  enseignants: string[]
  /** 1 = lundi … 6 = samedi */
  jour: number
  /** HH:MM */
  debut: string
  fin: string
  salle: string | null
  /** une lettre par semaine de l'année ('1' = le cours a lieu), la semaine 0 commençant au lundi `calendrier.lundiSemaine0` */
  semaines: string
  /** semaines où le cours est annulé (enseignant absent, sortie…) */
  annulations: { semaine: number; motif: string }[]
}

/** Séance ponctuelle : cours déplacé, remplacement de courte durée, séance exceptionnelle. */
export interface SeanceEdt {
  /** « x<id Kosmos> » */
  id: string
  date: string
  matiere: string
  classes: string[]
  groupes: string[]
  enseignants: string[]
  debut: string
  fin: string
  salle: string | null
  motif: string | null
}

export interface Periode {
  libelle: string
  debut: string
  fin: string
}

export interface CalendrierEdt {
  debutAnnee: string
  finAnnee: string
  /** lundi de la semaine 0 des chaînes `semaines` */
  lundiSemaine0: string
  vacances: Periode[]
  feries: { date: string; libelle: string }[]
  periodes: Periode[]
}

/** Aménagement d'emploi du temps d'un élève (PAP, ULIS, dispense…) entre deux semaines. */
export interface AmenagementEdt {
  debut: number
  fin: number
  /** cours qu'il ne suit pas */
  retires: string[]
  /** cours qu'il suit en plus */
  ajoutes: string[]
}

export const JOURS = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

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

export const lundiDe = (iso: string) => ajouterJours(iso, 1 - jourSemaine(iso))

/** Numéro de la semaine dans l'année scolaire (0 = semaine de la rentrée). */
export function indexSemaine(iso: string, cal: Pick<CalendrierEdt, 'lundiSemaine0'>): number {
  return Math.round((versDate(lundiDe(iso)).getTime() - versDate(cal.lundiSemaine0).getTime()) / (7 * 86400000))
}

/** Raison pour laquelle une date n'a pas cours (null = jour de cours). */
export function jourSansCours(iso: string, cal: Pick<CalendrierEdt, 'vacances' | 'feries' | 'debutAnnee' | 'finAnnee'>): string | null {
  if (iso < cal.debutAnnee || iso > cal.finAnnee) return "hors de l'année scolaire"
  if (jourSemaine(iso) === 7) return 'dimanche'
  const f = cal.feries.find((x) => x.date === iso)
  if (f) return f.libelle
  const v = cal.vacances.find((x) => iso >= x.debut && iso <= x.fin)
  return v ? v.libelle : null
}

export const enMinutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))

// ------------------------------------------------------------------ cours d'un jour

export interface SeanceDuJour {
  id: string
  coursId: string | null
  matiere: string
  classes: string[]
  groupes: string[]
  enseignants: string[]
  debut: string
  fin: string
  salle: string | null
}

/** Cours et séances qui ont réellement lieu ce jour-là (annulations et vacances déduites), triés par heure. */
export function seancesDuJour(iso: string, cours: CoursEdt[], seances: SeanceEdt[], cal: CalendrierEdt): SeanceDuJour[] {
  if (jourSansCours(iso, cal)) return []
  const s = indexSemaine(iso, cal)
  const j = jourSemaine(iso)
  const reguliers = cours
    .filter((c) => c.jour === j && c.semaines[s] === '1' && !c.annulations.some((a) => a.semaine === s))
    .map((c) => ({ id: `${c.id}@${iso}`, coursId: c.id, matiere: c.matiere, classes: c.classes, groupes: c.groupes, enseignants: c.enseignants, debut: c.debut, fin: c.fin, salle: c.salle }))
  const ponctuels = seances
    .filter((x) => x.date === iso)
    .map((x) => ({ id: x.id, coursId: null, matiere: x.matiere, classes: x.classes, groupes: x.groupes, enseignants: x.enseignants, debut: x.debut, fin: x.fin, salle: x.salle }))
  return [...reguliers, ...ponctuels].sort((a, b) => a.debut.localeCompare(b.debut))
}

export interface ParticipantEdt {
  classe: string | null
  groupes: string[]
  amenagements: AmenagementEdt[]
}

/** L'élève suit-il ce cours cette semaine-là ? Classe entière, ou membre d'un groupe ; aménagements individuels pris en compte. */
export function participe(e: ParticipantEdt, seance: Pick<SeanceDuJour, 'coursId' | 'classes' | 'groupes'>, semaine: number): boolean {
  const am = e.amenagements.filter((a) => semaine >= a.debut && semaine <= a.fin)
  if (seance.coursId && am.some((a) => a.ajoutes.includes(seance.coursId!))) return true
  const membre = seance.groupes.length ? e.groupes.some((g) => seance.groupes.includes(g)) : !!e.classe && seance.classes.includes(e.classe)
  if (!membre) return false
  return !(seance.coursId && am.some((a) => a.retires.includes(seance.coursId!)))
}

/** Élèves attendus à une séance. */
export function elevesDeSeance<E extends ParticipantEdt>(seance: Pick<SeanceDuJour, 'coursId' | 'classes' | 'groupes'>, eleves: E[], semaine: number): E[] {
  return eleves.filter((e) => participe(e, seance, semaine))
}

/** Cours hebdomadaires suivis par un élève (semaine donnée pour les aménagements), triés par jour et heure. */
export function coursDeLEleve(e: ParticipantEdt, cours: CoursEdt[], semaine: number): CoursEdt[] {
  return cours
    .filter((c) => c.semaines.includes('1') && participe(e, { coursId: c.id, classes: c.classes, groupes: c.groupes }, semaine))
    .sort((a, b) => a.jour - b.jour || a.debut.localeCompare(b.debut))
}

/** Fréquence lisible d'un cours : « chaque semaine », « une semaine sur deux »… */
export function frequence(c: Pick<CoursEdt, 'semaines'>): string {
  const actives = [...c.semaines].filter((x) => x === '1').length
  const total = c.semaines.length || 1
  const ratio = actives / total
  if (ratio > 0.7) return ''
  if (ratio > 0.3) return 'une semaine sur deux'
  return 'certaines semaines'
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

/** « Heure de vie de classe » : le cours tenu par le professeur principal avec sa classe. */
export const estVieDeClasse = (matiere: string) => {
  const m = nomNormalise(matiere)
  return m.includes('VIE DE CLASSE') || m === 'HVC'
}
