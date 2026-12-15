import { describe, expect, it } from 'vitest'
import { lireExportKosmos } from '../src/imports/kosmos'
import { appliquerEdt, referentielVide } from '../src/imports/referentiel'
import { fichesDeLaClasse, fichesDeLaSeance, seanceAProposer, seanceCourante, seancesDuProf, type Fiche } from '../src/shared/fiches'
import { ETIQUETTES, etiquettesDuNiveau, tendance, type Saisie } from '../src/shared/saisies'
import { exportKosmos } from './fixtures'

const ref = appliquerEdt(referentielVide(), lireExportKosmos(exportKosmos()), 'e.xml')
const prof = (nom: string) => ref.profs.find((p) => p.nom === nom)!.id
const eleve = (prenom: string) => ref.eleves.find((e) => e.prenom === prenom)!
const fiche = (prenom: string, profs: string[], fin: string | null = null): Fiche => ({
  id: `f-${prenom}`,
  eleveId: eleve(prenom).id,
  profs: profs.map(prof),
  objectif: '',
  debut: '2026-11-01',
  fin,
  creeLe: '',
  creePar: 'gestion',
  modifieLe: ''
})
const fiches = [fiche('Léa', ['MARTIN', 'DURAND']), fiche('Zoé', ['MARTIN']), fiche('Hugo', ['DURAND']), fiche('Edt', ['DURAND'], '2026-11-20')]
const prenoms = (l: { eleve: { prenom: string } }[]) => l.map((x) => x.eleve.prenom)

describe('saisie professeur', () => {
  it('cours du professeur et cours proposé selon l\'heure', () => {
    const s = seancesDuProf('2026-11-24', prof('MARTIN'), ref)
    expect(s.map((x) => x.id)).toEqual(['c1@2026-11-24'])
    expect(seanceCourante(s, 7 * 60 + 45)).toBeNull() // trop tôt
    expect(seanceCourante(s, 7 * 60 + 55)?.id).toBe('c1@2026-11-24') // 10 min avant
    expect(seanceCourante(s, 11 * 60)?.id).toBe('c1@2026-11-24') // rattrapage plus tard
    const d = seancesDuProf('2026-11-24', prof('DURAND'), ref)
    expect(seanceCourante(d, 9 * 60 + 30)?.id).toBe('c2@2026-11-24')
  })

  it("cours ouvert par défaut : en fin de journée, le dernier cours où il reste un élève à noter", () => {
    const s = seancesDuProf('2026-11-24', prof('DURAND'), ref).concat(seancesDuProf('2026-11-24', prof('MARTIN'), ref)).sort((a, b) => a.debut.localeCompare(b.debut))
    const suivis = (t: number, f: number) => (x: { id: string }) => (x.id.startsWith('c1') ? { total: t, faits: f } : { total: 0, faits: 0 })
    // 20h : le cours de 09h00 n'a aucun suivi, celui de 08h05 a un élève à noter
    expect(seanceAProposer(s, 20 * 60, suivis(1, 0))?.id).toBe('c1@2026-11-24')
    expect(seanceAProposer(s, 20 * 60, suivis(1, 1))?.id).toBe('c1@2026-11-24')
    expect(seanceAProposer(s, 20 * 60, suivis(0, 0))?.id).toBe('c2@2026-11-24')
  })

  it('élèves suivis présents : fiche du professeur, groupes, aménagements, séance ponctuelle', () => {
    const [maths] = seancesDuProf('2026-11-24', prof('MARTIN'), ref)
    // Zoé est dispensée de maths (aménagement) ; Hugo n'est pas en 6E1
    expect(prenoms(fichesDeLaSeance(maths, prof('MARTIN'), ref, fiches, '2026-11-24'))).toEqual(['Léa'])
    const allemand = seancesDuProf('2026-11-24', prof('DURAND'), ref)[0]
    expect(prenoms(fichesDeLaSeance(allemand, prof('DURAND'), ref, fiches, '2026-11-24'))).toEqual(['Léa', 'Hugo']) // tri par nom : MÜLLER, PETIT
    // 01/12 : séance exceptionnelle de DURAND en 6E1 → toutes les fiches des élèves présents
    const [x7] = seancesDuProf('2026-12-01', prof('DURAND'), ref)
    expect(x7.coursId).toBeNull()
    expect(prenoms(fichesDeLaSeance(x7, prof('DURAND'), ref, fiches, '2026-12-01'))).toEqual(['Zoé', 'Léa']) // BENOÎT, MÜLLER
    // fiche close le 20/11 : plus proposée
    expect(prenoms(fichesDeLaClasse('6E2', ref, fiches, '2026-11-24'))).toEqual(['Hugo'])
    expect(prenoms(fichesDeLaClasse('6E2', ref, fiches, '2026-11-19'))).toEqual(['Hugo', 'Edt'])
  })

  it('tendance : trois derniers cours du professeur avec l\'élève, avant le cours en cours', () => {
    const s = (date: string, debut: string, travail: 1 | 2 | 3, profId = 'p1', eleveId = 'e1') =>
      ({ id: `${date}${debut}${profId}${eleveId}`, date, debut, profId, eleveId, travail, comportement: 1 }) as Saisie
    const h = [s('2026-11-10', '08:00', 1), s('2026-11-12', '08:00', 2), s('2026-11-17', '08:00', 3), s('2026-11-19', '08:00', 2), s('2026-11-24', '08:00', 1), s('2026-11-24', '10:00', 3), s('2026-11-20', '08:00', 3, 'p2'), s('2026-11-21', '08:00', 3, 'p1', 'e2')]
    expect(tendance(h, 'e1', 'p1', { date: '2026-11-24', debut: '10:00' }).map((x) => x.travail)).toEqual([3, 2, 1])
    expect(tendance(h, 'e1', 'p1', { date: '2026-11-24', debut: '08:00' }).map((x) => x.date)).toEqual(['2026-11-12', '2026-11-17', '2026-11-19'])
    expect(tendance([], 'e1', 'p1', { date: '2026-11-24', debut: '08:00' })).toEqual([])
  })

  it('tendance : les cours où l\'élève était absent sont ignorés', () => {
    const s = (date: string, travail: 1 | 2 | 3, absent = false) => ({ id: date, date, debut: '08:00', profId: 'p1', eleveId: 'e1', travail, comportement: 1, ...(absent ? { absent: true } : {}) }) as Saisie
    const h = [s('2026-11-10', 3), s('2026-11-12', 2), s('2026-11-17', 1, true), s('2026-11-19', 1)]
    expect(tendance(h, 'e1', 'p1', { date: '2026-11-24', debut: '08:00' }).map((x) => x.date)).toEqual(['2026-11-10', '2026-11-12', '2026-11-19'])
  })

  it('étiquettes différentes pour Bien, Moyen et Difficile', () => {
    for (const c of ['travail', 'comportement'] as const) {
      const [b, m, d] = [1, 2, 3].map((n) => etiquettesDuNiveau(c, n as 1 | 2 | 3))
      expect(b).toEqual(ETIQUETTES[c].positives)
      expect(m.length).toBeGreaterThan(2)
      expect(d.length).toBeGreaterThan(2)
      expect(m.filter((e) => d.includes(e) || b.includes(e))).toEqual([])
    }
  })
})
