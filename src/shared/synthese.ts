/** Calculs des synthèses (période, répartitions, regroupements). Fonctions pures, testées. */
import { ajouterJours, lundiDe, type CalendrierEdt } from './edt'
import { ANCIENNES_NEGATIVES, ETIQUETTES, type Niveau, type Saisie } from './saisies'

export type TypePeriode = 'jour' | 'semaine' | 'mois' | 'periode' | 'annee'

export interface Bornes {
  debut: string
  fin: string
  libelle: string
}

const moisLong = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
export const dateLongue = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const dateCourte = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const finDuMois = (iso: string) => {
  const d = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0))
  return d.toISOString().slice(0, 10)
}

/** Périodes de l'emploi du temps utilisables comme filtre (sans « Année scolaire »). */
export const periodesUtiles = (cal: CalendrierEdt | null) => (cal?.periodes ?? []).filter((p) => !/ann[ée]e/i.test(p.libelle)).sort((a, b) => a.debut.localeCompare(b.debut) || a.libelle.localeCompare(b.libelle))

/** Bornes d'une période contenant `jour`. Pour « periode », `libellePeriode` choisit la période de l'emploi du temps. */
export function bornes(type: TypePeriode, jour: string, cal: CalendrierEdt | null, libellePeriode?: string): Bornes {
  switch (type) {
    case 'jour':
      return { debut: jour, fin: jour, libelle: dateLongue(jour) }
    case 'semaine': {
      const l = lundiDe(jour)
      const v = ajouterJours(l, 6)
      return { debut: l, fin: v, libelle: `Semaine du ${dateCourte(l)} au ${dateCourte(ajouterJours(l, 4))}` }
    }
    case 'mois': {
      const d = `${jour.slice(0, 7)}-01`
      return { debut: d, fin: finDuMois(d), libelle: moisLong(d) }
    }
    case 'periode': {
      const ps = periodesUtiles(cal)
      const p = ps.find((x) => x.libelle === libellePeriode) ?? ps.find((x) => jour >= x.debut && jour <= x.fin) ?? ps[0]
      if (p) return { debut: p.debut, fin: p.fin, libelle: p.libelle }
      return bornes('annee', jour, cal)
    }
    case 'annee': {
      if (cal) return { debut: cal.debutAnnee, fin: cal.finAnnee, libelle: 'Année scolaire' }
      const a = Number(jour.slice(0, 4)) - (Number(jour.slice(5, 7)) < 8 ? 1 : 0)
      return { debut: `${a}-08-15`, fin: `${a + 1}-07-31`, libelle: `Année ${a}-${a + 1}` }
    }
  }
}

/** Jour de référence de la période précédente (-1) ou suivante (+1). */
export function decaler(type: TypePeriode, jour: string, sens: 1 | -1): string {
  if (type === 'jour') {
    let d = ajouterJours(jour, sens)
    // on saute le week-end
    while ([0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay())) d = ajouterJours(d, sens)
    return d
  }
  if (type === 'semaine') return ajouterJours(jour, 7 * sens)
  if (type === 'mois') {
    const [a, m] = [Number(jour.slice(0, 4)), Number(jour.slice(5, 7))]
    const d = new Date(Date.UTC(a, m - 1 + sens, 1))
    return d.toISOString().slice(0, 10)
  }
  return jour
}

export type Repartition = Record<Niveau, number>
const vide = (): Repartition => ({ 1: 0, 2: 0, 3: 0 })

export interface Groupe {
  cle: string
  /** cours renseignés avec l'élève présent */
  total: number
  ras: number
  absences: number
  travail: Repartition
  comportement: Repartition
  etiquettes: [string, number][]
}

function regrouper(saisies: Saisie[], cle: string): Groupe {
  const g: Groupe = { cle, total: 0, ras: 0, absences: 0, travail: vide(), comportement: vide(), etiquettes: [] }
  const et = new Map<string, number>()
  for (const s of saisies) {
    if (s.absent) {
      g.absences++
      continue
    }
    g.total++
    if (s.ras) g.ras++
    g.travail[s.travail]++
    g.comportement[s.comportement]++
    for (const e of s.etiquettes) et.set(e, (et.get(e) ?? 0) + 1)
  }
  g.etiquettes = [...et.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
  return g
}

export function grouperPar(saisies: Saisie[], cle: (s: Saisie) => string): Groupe[] {
  const m = new Map<string, Saisie[]>()
  for (const s of saisies) m.set(cle(s), [...(m.get(cle(s)) ?? []), s])
  return [...m.entries()].map(([k, l]) => regrouper(l, k)).sort((a, b) => b.total - a.total || a.cle.localeCompare(b.cle, 'fr'))
}

export const global = (saisies: Saisie[]) => regrouper(saisies, 'tout')

/** Étiquettes classées : difficultés d'abord, puis points positifs. */
const NEGATIVES = new Set<string>([
  ...ETIQUETTES.travail.moyennes,
  ...ETIQUETTES.travail.difficiles,
  ...ETIQUETTES.comportement.moyennes,
  ...ETIQUETTES.comportement.difficiles,
  ...ANCIENNES_NEGATIVES
])
export const estNegative = (e: string) => NEGATIVES.has(e)

/** Une semaine de l'évolution d'un élève. */
export interface Semaine {
  lundi: string
  total: number
  absences: number
  travail: Repartition
  comportement: Repartition
}

/** Évolution semaine par semaine entre deux dates (les semaines sans saisie sont présentes, à zéro). */
export function parSemaine(saisies: Saisie[], debut: string, fin: string): Semaine[] {
  const out: Semaine[] = []
  for (let l = lundiDe(debut); l <= fin; l = ajouterJours(l, 7)) {
    const v = ajouterJours(l, 6)
    const g = regrouper(saisies.filter((s) => s.date >= l && s.date <= v), l)
    out.push({ lundi: l, total: g.total, absences: g.absences, travail: g.travail, comportement: g.comportement })
  }
  return out
}

/** Part des 😊 (0 à 1), null sans saisie. */
export const partBien = (r: Repartition) => {
  const t = r[1] + r[2] + r[3]
  return t ? r[1] / t : null
}

/** Tri chronologique d'une liste de saisies. */
export const chronologique = (l: Saisie[]) => [...l].sort((a, b) => a.date.localeCompare(b.date) || a.debut.localeCompare(b.debut))
