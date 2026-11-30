/**
 * Lecture de l'export XML de l'emploi du temps MBN (logiciel EMP-Kosmos, racine <scheduleExport>, versions 8 et 9).
 * Tout est lu dans le navigateur.
 */
import { XMLParser } from 'fast-xml-parser'
import { lundiDe, type AmenagementEdt, type CalendrierEdt, type CoursEdt, type Periode, type SeanceEdt } from '../shared/edt'
import { ErreurImport } from './erreurs'

export interface ProfEdt {
  edtId: string
  nom: string
  prenom: string
}

export interface EleveEdt {
  edtId: string
  nom: string
  prenom: string
  dateNaissance: string | null
  classe: string | null
  groupes: string[]
  amenagements: AmenagementEdt[]
}

type AvecProfsEdt<T> = Omit<T, 'enseignants'> & { enseignants: string[] }

export interface EdtLu {
  logiciel: string
  version: string | null
  dateExport: string | null
  uai: string | null
  calendrier: CalendrierEdt
  profs: ProfEdt[]
  /** enseignants : identifiants Kosmos (rapprochés des professeurs dans le référentiel) */
  cours: AvecProfsEdt<CoursEdt>[]
  seances: AvecProfsEdt<SeanceEdt>[]
  eleves: EleveEdt[]
  avertissements: string[]
}

type Noeud = Record<string, any>

const analyseur = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  parseAttributeValue: false,
  removeNSPrefix: true,
  isArray: (nom) =>
    ['school', 'period', 'holiday', 'slot', 'subject', 'teacher', 'class', 'group', 'classroom', 'student', 'adjustment', 'course', 'cancellation', 'exceptionalSession'].includes(nom)
})

const tab = (n: unknown, ...chemin: string[]): Noeud[] => {
  let c: any = n
  for (const k of chemin) {
    if (Array.isArray(c)) c = c[0]
    if (!c || typeof c !== 'object') return []
    c = c[k]
  }
  if (!c) return []
  return Array.isArray(c) ? c : [c]
}
const att = (n: Noeud | undefined, k: string): string | null => {
  const v = n?.[`@${k}`]
  return v === undefined || v === null || v === '' ? null : String(v).trim()
}
const ids = (n: Noeud, conteneur: string, element: string) => tab(n, conteneur, element).map((x) => att(x, 'id')).filter((x): x is string => !!x)
const hhmm = (s: string | null) => (s ? s.slice(0, 5) : '')

/** L'en-tête contient des commentaires « <!-- ETABLISSEMENT_UAI : 0681365P --> ». */
function commentaire(texte: string, cle: string): string | null {
  return new RegExp(`<!--\\s*${cle}\\s*:\\s*([^-]+?)\\s*-->`).exec(texte.slice(0, 2000))?.[1] ?? null
}

export const estExportKosmos = (texte: string) => /<scheduleExport\b/.test(texte.slice(0, 3000))

/** Texte du fichier (UTF-8, ou l'encodage annoncé dans l'en-tête XML). */
export function decoder(octets: Uint8Array): string {
  const tete = new TextDecoder('latin1').decode(octets.subarray(0, 200))
  const enc = /encoding\s*=\s*["']([^"']+)["']/i.exec(tete)?.[1]?.toLowerCase() ?? 'utf-8'
  try {
    return new TextDecoder(enc).decode(octets).replace(/^\uFEFF/, '')
  } catch {
    return new TextDecoder('utf-8').decode(octets).replace(/^\uFEFF/, '')
  }
}

export function lireExportKosmos(texte: string): EdtLu {
  if (!estExportKosmos(texte)) throw new ErreurImport("Ce fichier n'est pas un export d'emploi du temps MBN (balise <scheduleExport> attendue).")
  let doc: Noeud
  try {
    doc = analyseur.parse(texte)
  } catch {
    throw new ErreurImport("L'export d'emploi du temps est illisible (XML invalide).")
  }
  const racine = doc.scheduleExport as Noeud
  const ecole = tab(racine, 'schools', 'school')[0]
  if (!ecole) throw new ErreurImport("L'export d'emploi du temps ne contient aucun établissement.")
  const avertissements: string[] = []

  // ---------------------------------------------------------------- calendrier
  const an = tab(ecole, 'schoolYear')[0] ?? ecole.schoolYear
  const debutAnnee = att(an, 'startDate')
  const finAnnee = att(an, 'endDate')
  if (!debutAnnee || !finAnnee) throw new ErreurImport("L'export ne précise pas les dates de l'année scolaire.")
  const periodes: Periode[] = tab(an, 'periods', 'period')
    .map((p) => ({ libelle: att(p, 'label') ?? '', debut: att(p, 'startDate') ?? '', fin: att(p, 'endDate') ?? '' }))
    .filter((p) => p.libelle && p.debut && p.fin)
  const vacances: Periode[] = []
  const feries: { date: string; libelle: string }[] = []
  for (const h of tab(an, 'holidays', 'holiday')) {
    const libelle = att(h, 'label') ?? 'Jour sans cours'
    const debut = att(h, 'startDate')
    const fin = att(h, 'endDate') ?? debut
    if (!debut || !fin) continue
    if (debut === fin) feries.push({ date: debut, libelle })
    else vacances.push({ libelle, debut, fin })
  }
  const calendrier: CalendrierEdt = {
    debutAnnee,
    finAnnee,
    lundiSemaine0: lundiDe(debutAnnee),
    vacances: vacances.sort((a, b) => a.debut.localeCompare(b.debut)),
    feries: feries.sort((a, b) => a.date.localeCompare(b.date)),
    periodes
  }

  // ---------------------------------------------------------------- nomenclatures
  const creneaux = new Map(tab(ecole, 'slots', 'slot').map((s) => [Number(att(s, 'id')), { debut: hhmm(att(s, 'start')), fin: hhmm(att(s, 'end')) }]))
  const matieres = new Map(tab(ecole, 'subjects', 'subject').map((s) => [att(s, 'id')!, att(s, 'label') ?? '']))
  const classes = new Map(tab(ecole, 'classes', 'class').map((s) => [att(s, 'id')!, att(s, 'label') ?? '']))
  const groupes = new Map(tab(ecole, 'groups', 'group').map((s) => [att(s, 'id')!, att(s, 'label') ?? '']))
  const salles = new Map(tab(ecole, 'classrooms', 'classroom').map((s) => [att(s, 'id')!, att(s, 'label') ?? '']))
  const profs: ProfEdt[] = tab(ecole, 'teachers', 'teacher')
    .map((t) => ({ edtId: att(t, 'id') ?? '', nom: att(t, 'lastname') ?? '', prenom: att(t, 'firstname') ?? '' }))
    .filter((p) => p.edtId && p.nom)

  // ---------------------------------------------------------------- élèves
  const eleves: EleveEdt[] = tab(ecole, 'students', 'student')
    .map((s) => ({
      edtId: att(s, 'id') ?? '',
      nom: (att(s, 'lastname') ?? '').toUpperCase(),
      prenom: att(s, 'firstname') ?? '',
      dateNaissance: att(s, 'dateofbirth'),
      classe: classes.get(att(tab(s, 'class')[0], 'id') ?? '') ?? null,
      groupes: ids(s, 'groups', 'group').map((g) => groupes.get(g)).filter((g): g is string => !!g),
      amenagements: tab(s, 'adjustments', 'adjustment').map((a) => ({
        debut: Number(att(a, 'startWeek') ?? 0) - 1,
        fin: Number(att(a, 'endWeek') ?? 99) - 1,
        retires: ids(a, 'unattendedCourses', 'course').map((c) => `c${c}`),
        ajoutes: ids(a, 'addedCourses', 'course').map((c) => `c${c}`)
      }))
    }))
    .filter((e) => e.edtId && e.nom)

  // classes d'un groupe = classes de ses élèves
  const classesDuGroupe = new Map<string, Set<string>>()
  for (const e of eleves) for (const g of e.groupes) if (e.classe) classesDuGroupe.set(g, (classesDuGroupe.get(g) ?? new Set()).add(e.classe))
  const classesDe = (cl: string[], gr: string[]) => [...new Set([...cl, ...gr.flatMap((g) => [...(classesDuGroupe.get(g) ?? [])])])].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))

  const horaire = (n: Noeud): { debut: string; fin: string } | null => {
    const debut = Number(att(n, 'startSlot'))
    const nb = Math.max(1, Number(att(n, 'numberOfSlots') ?? 1))
    const a = creneaux.get(debut)
    const b = creneaux.get(debut + nb - 1)
    return a && b ? { debut: a.debut, fin: b.fin } : null
  }

  // ---------------------------------------------------------------- cours hebdomadaires
  let sansHoraire = 0
  const cours: EdtLu['cours'] = []
  for (const c of tab(ecole, 'courses', 'course')) {
    const h = horaire(c)
    const id = att(c, 'id')
    if (!h || !id) {
      sansHoraire++
      continue
    }
    const cl = ids(c, 'classes', 'class').map((x) => classes.get(x)).filter((x): x is string => !!x)
    const gr = ids(c, 'groups', 'group').map((x) => groupes.get(x)).filter((x): x is string => !!x)
    cours.push({
      id: `c${id}`,
      matiere: matieres.get(att(tab(c, 'subject')[0], 'id') ?? '') || 'Sans matière',
      classes: classesDe(cl, gr),
      groupes: gr,
      enseignants: ids(c, 'teachers', 'teacher'),
      jour: Number(att(c, 'day')),
      debut: h.debut,
      fin: h.fin,
      salle: salles.get(att(tab(c, 'classroom')[0], 'id') ?? '') ?? null,
      semaines: att(c, 'weeks') ?? '',
      annulations: tab(c, 'cancellations', 'cancellation').map((a) => ({ semaine: Number(att(a, 'week')) - 1, motif: att(a, 'reason') ?? 'Annulé' }))
    })
  }
  if (!cours.length) throw new ErreurImport("Aucun cours lisible dans l'export d'emploi du temps.")

  // ---------------------------------------------------------------- séances ponctuelles
  const seances: EdtLu['seances'] = []
  for (const x of tab(ecole, 'exceptionalSessions', 'exceptionalSession')) {
    const h = horaire(x)
    const id = att(x, 'id')
    const date = att(x, 'date')
    if (!h || !id || !date) continue
    const cl = ids(x, 'classes', 'class').map((y) => classes.get(y)).filter((y): y is string => !!y)
    const gr = ids(x, 'groups', 'group').map((y) => groupes.get(y)).filter((y): y is string => !!y)
    seances.push({
      id: `x${id}`,
      date,
      matiere: matieres.get(att(tab(x, 'subject')[0], 'id') ?? '') || 'Sans matière',
      classes: classesDe(cl, gr),
      groupes: gr,
      enseignants: ids(x, 'teachers', 'teacher'),
      debut: h.debut,
      fin: h.fin,
      salle: salles.get(att(tab(x, 'classroom')[0], 'id') ?? '') ?? null,
      motif: att(x, 'reason')
    })
  }

  // ---------------------------------------------------------------- contrôles
  const nbSemaines = Math.round((Date.parse(finAnnee) - Date.parse(calendrier.lundiSemaine0)) / (7 * 86400000)) + 1
  if (cours.some((c) => c.semaines.length && Math.abs(c.semaines.length - nbSemaines) > 1)) {
    avertissements.push(`Le découpage en semaines de l'export (${cours[0].semaines.length}) ne correspond pas à l'année scolaire (${nbSemaines}) : vérifiez les dates des cours.`)
  }
  if (sansHoraire) avertissements.push(`${sansHoraire} cours sans horaire lisible : ignorés.`)
  const sansClasse = eleves.filter((e) => !e.classe).length
  if (sansClasse) avertissements.push(`${sansClasse} élève(s) de l'emploi du temps sans classe.`)
  const sansProf = cours.filter((c) => !c.enseignants.length).length
  if (sansProf) avertissements.push(`${sansProf} cours sans enseignant (permanences, dispositifs…).`)

  return {
    logiciel: att(racine, 'software') ?? 'EMP-Kosmos',
    version: att(racine, 'version'),
    dateExport: att(racine, 'exportDate'),
    uai: commentaire(texte, 'ETABLISSEMENT_UAI'),
    calendrier,
    profs,
    cours,
    seances,
    eleves,
    avertissements
  }
}
