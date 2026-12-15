import { describe, expect, it } from 'vitest'
import type { CalendrierEdt } from '../src/shared/edt'
import type { Saisie } from '../src/shared/saisies'
import { bornes, decaler, estNegative, global, grouperPar, parSemaine, partBien, periodesUtiles } from '../src/shared/synthese'

const cal: CalendrierEdt = {
  debutAnnee: '2026-09-01',
  finAnnee: '2027-07-04',
  lundiSemaine0: '2026-08-31',
  vacances: [],
  feries: [],
  periodes: [
    { libelle: 'Année scolaire', debut: '2026-09-01', fin: '2027-07-04' },
    { libelle: 'Semestre 2', debut: '2027-01-24', fin: '2027-07-04' },
    { libelle: 'Semestre 1', debut: '2026-09-01', fin: '2027-01-23' }
  ]
}
const s = (date: string, travail: 1 | 2 | 3, comportement: 1 | 2 | 3, matiere = 'MATHS', etiquettes: string[] = []) =>
  ({ id: date + matiere + travail, date, debut: '08:00', travail, comportement, matiere, etiquettes, ras: false, eleveId: 'e', profId: 'p' }) as Saisie

describe('synthèses', () => {
  it('bornes des périodes', () => {
    expect(bornes('jour', '2026-11-30', cal)).toMatchObject({ debut: '2026-11-30', fin: '2026-11-30' })
    expect(bornes('semaine', '2026-12-03', cal)).toMatchObject({ debut: '2026-11-30', fin: '2026-12-06' })
    expect(bornes('mois', '2027-02-14', cal)).toMatchObject({ debut: '2027-02-01', fin: '2027-02-28' })
    expect(bornes('periode', '2026-11-30', cal)).toMatchObject({ libelle: 'Semestre 1', fin: '2027-01-23' })
    expect(bornes('periode', '2026-11-30', cal, 'Semestre 2')).toMatchObject({ debut: '2027-01-24' })
    expect(bornes('annee', '2026-11-30', cal)).toMatchObject({ debut: '2026-09-01', fin: '2027-07-04' })
    expect(periodesUtiles(cal).map((p) => p.libelle)).toEqual(['Semestre 1', 'Semestre 2'])
  })

  it('navigation : jours ouvrés, semaines, mois', () => {
    expect(decaler('jour', '2026-11-27', 1)).toBe('2026-11-30') // vendredi → lundi
    expect(decaler('jour', '2026-11-30', -1)).toBe('2026-11-27')
    expect(decaler('semaine', '2026-11-30', -1)).toBe('2026-11-23')
    expect(decaler('mois', '2026-12-15', 1)).toBe('2027-01-01')
  })

  it('répartitions, regroupements, évolution hebdomadaire', () => {
    const l = [s('2026-11-16', 1, 2, 'MATHS', ['Bavardages']), s('2026-11-17', 3, 3, 'ANGLAIS', ['Bavardages', 'Retard']), s('2026-11-30', 1, 1)]
    const g = global(l)
    expect(g).toMatchObject({ total: 3, travail: { 1: 2, 2: 0, 3: 1 }, comportement: { 1: 1, 2: 1, 3: 1 } })
    expect(g.etiquettes).toEqual([['Bavardages', 2], ['Retard', 1]])
    expect(grouperPar(l, (x) => x.matiere).map((x) => [x.cle, x.total])).toEqual([['MATHS', 2], ['ANGLAIS', 1]])
    const w = parSemaine(l, '2026-11-16', '2026-12-01')
    expect(w.map((x) => [x.lundi, x.total])).toEqual([['2026-11-16', 2], ['2026-11-23', 0], ['2026-11-30', 1]])
    expect(partBien(g.travail)).toBeCloseTo(2 / 3)
  })

  it('absences : comptées à part, hors répartitions', () => {
    const absent = { ...s('2026-11-18', 1, 1), id: 'abs', absent: true, ras: false } as Saisie
    const g = global([s('2026-11-16', 3, 2), absent])
    expect(g).toMatchObject({ total: 1, absences: 1, travail: { 1: 0, 2: 0, 3: 1 }, comportement: { 1: 0, 2: 1, 3: 0 } })
    expect(parSemaine([absent], '2026-11-16', '2026-11-20')[0]).toMatchObject({ total: 0, absences: 1 })
  })

  it('étiquettes négatives : nouvelles (Moyen, Difficile) et anciennes', () => {
    expect(estNegative('Bavardages')).toBe(true)
    expect(estNegative('Insolence')).toBe(true)
    expect(estNegative("Pas d'investissement")).toBe(true)
    expect(estNegative('Calme')).toBe(false)
  })
})
