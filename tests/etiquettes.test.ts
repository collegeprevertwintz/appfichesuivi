import { describe, expect, it } from 'vitest'
import { ajouter, classeur, etiquettesParDefaut, lireParametres, MAX_PAR_NIVEAU, proposees, reinitialiser, retirer, type ParametresEtiquettes } from '../src/shared/etiquettes'
import { ETIQUETTES } from '../src/shared/saisies'

const ok = (x: ParametresEtiquettes | string) => {
  if (typeof x === 'string') throw new Error(x)
  return x
}

describe('étiquettes réglables', () => {
  it('liste d’origine identique aux étiquettes livrées', () => {
    const d = etiquettesParDefaut()
    expect(proposees(d, 'travail', 2)).toEqual(ETIQUETTES.travail.moyennes)
    expect(proposees(d, 'comportement', 3)).toEqual(ETIQUETTES.comportement.difficiles)
    expect(lireParametres(null)).toEqual(d)
    expect(lireParametres({ travail: [{ libelle: '  A  b ', niveau: 2 }, { libelle: 'x', niveau: 7 }] }).travail).toEqual([{ libelle: 'A b', niveau: 2 }])
  })

  it('ajouter, refuser les doublons, retirer puis remettre à un autre niveau', () => {
    let p = ok(ajouter(etiquettesParDefaut(), 'comportement', 2, '  Oubli du carnet '))
    expect(proposees(p, 'comportement', 2)).toContain('Oubli du carnet')
    expect(ajouter(p, 'comportement', 3, 'oubli du CARNET')).toMatch(/existe déjà/)
    expect(ajouter(p, 'comportement', 1, '   ')).toMatch(/libellé/)
    p = retirer(p, 'comportement', 'Oubli du carnet')
    expect(proposees(p, 'comportement', 2)).not.toContain('Oubli du carnet')
    p = ok(ajouter(p, 'comportement', 3, 'oubli du carnet'))
    expect(proposees(p, 'comportement', 3)).toContain('Oubli du carnet')
    expect(p.comportement.filter((e) => e.libelle === 'Oubli du carnet')).toHaveLength(1)
  })

  it('limite par niveau', () => {
    let p = etiquettesParDefaut()
    for (let i = proposees(p, 'travail', 1).length; i < MAX_PAR_NIVEAU; i++) p = ok(ajouter(p, 'travail', 1, `T${i}`))
    expect(ajouter(p, 'travail', 1, 'Une de trop')).toMatch(/au plus/)
  })

  it('classement : niveau réglé, étiquettes retirées et anciennes', () => {
    let p = ok(ajouter(etiquettesParDefaut(), 'travail', 3, 'Copie blanche'))
    p = ok(ajouter(p, 'comportement', 1, 'Souriant'))
    p = retirer(p, 'travail', 'Copie blanche')
    const neg = classeur(p)
    expect(neg('Copie blanche')).toBe(true)
    expect(neg('Souriant')).toBe(false)
    expect(neg('Bavardages')).toBe(true)
    expect(neg("Pas d'investissement")).toBe(true)
    expect(neg('Calme')).toBe(false)
    const r = reinitialiser(p)
    expect(proposees(r, 'comportement', 1)).toEqual(ETIQUETTES.comportement.positives)
    expect(r.comportement.find((e) => e.libelle === 'Souriant')).toMatchObject({ retiree: true, niveau: 1 })
  })
})
