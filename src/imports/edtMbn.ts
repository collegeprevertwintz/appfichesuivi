/**
 * Lecture de l'export « cours » de l'emploi du temps MBN (Skolengo / Kosmos) : une ligne par cours et par créneau hebdomadaire.
 * Repris de PerdirNote.
 */
import type { CoursEdt, FrequenceEdt } from '../shared/edt'
import { ErreurImport } from './erreurs'
import { lireXlsx, type Cellule } from './xlsx'

/** Lecture de l'export « cours » (une ligne par cours et par créneau hebdomadaire). */
export function lireExportCours(octets: Uint8Array): { cours: Omit<CoursEdt, 'id'>[]; avertissements: string[] } {
  const lignes = lireXlsx(octets)
  const iEntete = lignes.findIndex((l) => l.some((c) => typeof c === 'string' && /mati[eè]re/i.test(c)) && l.some((c) => typeof c === 'string' && /^jour$/i.test(c.trim())))
  if (iEntete < 0) throw new ErreurImport('Ce fichier ne ressemble pas à un export des cours (colonnes « Matière », « Jour », « Heure de début » attendues).')
  const entete = lignes[iEntete].map((c) => (typeof c === 'string' ? c.trim().toLowerCase() : ''))
  const col = (...noms: string[]) => entete.findIndex((e) => noms.some((n) => e === n || e.startsWith(n)))
  const C = {
    matiere: col('matière', 'matiere'),
    classes: col('classes', 'classe'),
    groupes: col('groupes', 'groupe'),
    enseignants: col('enseignants', 'enseignant', 'professeurs'),
    duree: col('durée', 'duree'),
    periodes: col('périodes', 'periodes', 'période'),
    frequence: col('fréquence', 'frequence'),
    jour: col('jour'),
    debut: col('heure de début', 'heure de debut', 'début', 'heure'),
    alignement: col('alignement'),
    salle: col('salle'),
    effectif: col('effectif')
  }
  if (C.jour < 0 || C.debut < 0 || C.matiere < 0) throw new ErreurImport('Colonnes « Matière », « Jour » ou « Heure de début » introuvables.')
  const txt = (l: Cellule[], i: number) => (i >= 0 && l[i] !== null && l[i] !== undefined ? String(l[i]).trim() : '')
  const minutes = (v: Cellule): number | null => {
    if (typeof v === 'number') return Math.round(v * 1440)
    const m = String(v ?? '').match(/(\d{1,2})[:h](\d{2})/)
    return m ? Number(m[1]) * 60 + Number(m[2]) : null
  }
  const jours: Record<string, number> = { lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6 }
  const cours: Omit<CoursEdt, 'id'>[] = []
  const periodesInconnues = new Map<string, number>()
  let ignores = 0
  for (const l of lignes.slice(iEntete + 1)) {
    const matiere = txt(l, C.matiere)
    const jour = jours[txt(l, C.jour).toLowerCase()]
    const debutMin = minutes(l[C.debut] ?? null)
    if (!matiere || !jour || debutMin === null) {
      if (l.some((c) => c !== null && String(c).trim())) ignores++
      continue
    }
    const freq = txt(l, C.frequence)
    const frequence: FrequenceEdt = /sem\.?\s*a\b|\(a\)/i.test(freq) ? 'A' : /sem\.?\s*b\b|\(b\)/i.test(freq) ? 'B' : 'H'
    const p = txt(l, C.periodes)
    const periode = !p || /ann[ée]e/i.test(p) ? 'annee' : /semestre\s*1/i.test(p) ? 'S1' : /semestre\s*2/i.test(p) ? 'S2' : p
    if (!['annee', 'S1', 'S2'].includes(periode)) periodesInconnues.set(periode, (periodesInconnues.get(periode) ?? 0) + 1)
    const duree = minutes(l[C.duree] ?? null) ?? 60
    const effectif = C.effectif >= 0 && typeof l[C.effectif] === 'number' ? (l[C.effectif] as number) : null
    const liste = (s: string) => s.split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean)
    cours.push({
      matiere,
      classes: liste(txt(l, C.classes)),
      groupe: txt(l, C.groupes) || null,
      enseignants: liste(txt(l, C.enseignants)),
      dureeMin: duree > 0 ? duree : 60,
      periode,
      frequence,
      jour,
      debut: `${String(Math.floor(debutMin / 60)).padStart(2, '0')}:${String(debutMin % 60).padStart(2, '0')}`,
      salle: txt(l, C.salle) || null,
      effectif: effectif && effectif > 0 ? effectif : null,
      aligne: /^oui$/i.test(txt(l, C.alignement))
    })
  }
  if (!cours.length) throw new ErreurImport('Aucun cours lisible dans ce fichier.')
  const avertissements: string[] = []
  for (const [p, n] of periodesInconnues) avertissements.push(`${n} cours sur la période « ${p} » : comptés comme toute l'année.`)
  const sansClasse = cours.filter((c) => !c.classes.length).length
  if (sansClasse) avertissements.push(`${sansClasse} cours sans classe (dispositifs, ULIS, CDI…) : ils ne seront rattachés à aucune classe.`)
  if (ignores) avertissements.push(`${ignores} ligne(s) incomplète(s) ignorée(s).`)
  return { cours, avertissements }
}

