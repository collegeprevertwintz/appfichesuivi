import { describe, expect, it } from 'vitest'
import { lireExportCours } from '../src/imports/edtMbn'
import { appliquerEdt, appliquerEleves, appliquerNomenclature, controles, nomAffiche, referentielVide } from '../src/imports/referentiel'
import { lireSiecle } from '../src/imports/siecle'
import { exportCours, xmlEleves, xmlNomenclature } from './fixtures'

const ELEVES = [
  { id: '1', nom: 'Müller', prenom: 'Léa', div: '6A' },
  { id: '2', nom: 'Benoît', prenom: 'Zoé', div: '6SEGPA', mef: '16410005110' },
  { id: '3', nom: 'Parti', prenom: 'Jean', div: 'Inactifs' },
  { id: '4', nom: 'Sans', prenom: 'Classe' }
]

describe('imports SIECLE', () => {
  it('lit les élèves (ISO-8859-15), ignore les inactifs et sans classe', () => {
    const lu = lireSiecle('ElevesSansAdresses.xml', xmlEleves(ELEVES))
    expect(lu.type).toBe('siecle_eleves')
    if (lu.type !== 'siecle_eleves') return
    expect(lu.entete.uai).toBe('0670001A')
    expect(lu.eleves.map((e) => [e.nom, e.prenom, e.division])).toEqual([
      ['MÜLLER', 'Léa', '6A'],
      ['BENOÎT', 'Zoé', '6SEGPA'],
      ['PARTI', 'Jean', null],
      ['SANS', 'Classe', null]
    ])
    const ref = appliquerEleves(referentielVide(), lu, 'ElevesSansAdresses.xml')
    expect(ref.eleves).toHaveLength(2)
    expect(ref.imports.eleves?.avertissements?.[0]).toMatch(/2 élève/)
  })

  it('la nomenclature donne le libellé de formation, avant ou après les élèves', () => {
    const el = lireSiecle('e.xml', xmlEleves(ELEVES))
    const nom = lireSiecle('Nomenclature.xml', xmlNomenclature())
    if (el.type !== 'siecle_eleves' || nom.type !== 'siecle_nomenclature') throw new Error()
    const avant = appliquerEleves(appliquerNomenclature(referentielVide(), nom.nomenclature, 'n', null), el, 'e')
    const apres = appliquerNomenclature(appliquerEleves(referentielVide(), el, 'e'), nom.nomenclature, 'n', null)
    for (const r of [avant, apres]) expect(r.eleves.find((e) => e.prenom === 'Zoé')?.formation).toBe('6ème SEGPA')
  })

  it('refuse un fichier non reconnu', () => {
    expect(() => lireSiecle('x.xml', new TextEncoder().encode('<AUTRE/>'))).toThrow(/n'est pas reconnu/)
  })
})

describe('import emploi du temps MBN', () => {
  it("lit l'export « cours »", () => {
    const { cours, avertissements } = lireExportCours(exportCours())
    expect(cours).toHaveLength(5)
    expect(cours[0]).toMatchObject({ matiere: 'MATHEMATIQUES', classes: ['6A'], jour: 1, debut: '08:00', dureeMin: 60, frequence: 'H', periode: 'annee' })
    expect(cours[1].frequence).toBe('A')
    expect(cours[2]).toMatchObject({ classes: ['6A', '6B'], groupe: '6AB_ANG1', periode: 'S1' })
    expect(cours[4]).toMatchObject({ debut: '13:30', dureeMin: 120 })
    expect(avertissements).toEqual([])
  })

  it('construit la liste des professeurs et garde les identifiants au réimport', () => {
    const el = lireSiecle('e.xml', xmlEleves(ELEVES))
    if (el.type !== 'siecle_eleves') throw new Error()
    const r1 = appliquerEdt(appliquerEleves(referentielVide(), el, 'e'), exportCours(), 'cours.xlsx')
    expect(r1.profs.map((p) => p.nom)).toEqual(['Durand Anne-Sophie', 'Leroy Marc', 'Martin Paul'])
    expect(r1.profs.find((p) => p.nom === 'Martin Paul')?.classes).toEqual(['6A', '6B'])
    expect(r1.classes).toEqual(['6A', '6B', '6SEGPA'])
    expect(controles(r1)).toEqual(["Classes de l'emploi du temps sans élèves dans SIECLE : 6B."])
    const r2 = appliquerEleves(appliquerEdt(r1, exportCours(), 'cours2.xlsx'), el, 'e2')
    expect(r2.profs.map((p) => p.id)).toEqual(r1.profs.map((p) => p.id))
    expect(r2.eleves.map((p) => p.id)).toEqual(r1.eleves.map((p) => p.id))
  })

  it('refuse un classeur qui ne ressemble pas à un export des cours', async () => {
    const { xlsx } = await import('./fixtures')
    expect(() => lireExportCours(xlsx([['Nom', 'Prénom'], ['A', 'B']]))).toThrow(/export des cours/)
  })

  it('met en forme les noms', () => {
    expect(nomAffiche('DE LA FONTAINE MARIE-ÈVE')).toBe('De La Fontaine Marie-Ève')
    expect(nomAffiche("N'DIAYE  AWA")).toBe("N'Diaye Awa")
  })
})
