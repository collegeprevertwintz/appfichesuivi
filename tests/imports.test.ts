import { describe, expect, it } from 'vitest'
import { decoder, estExportKosmos, lireExportKosmos } from '../src/imports/kosmos'
import { appliquerEdt, nomAffiche, referentielVide } from '../src/imports/referentiel'
import { elevesDeSeance, indexSemaine, jourSansCours, seancesDuJour } from '../src/shared/edt'
import { equipeDeLEleve } from '../src/shared/fiches'
import { exportKosmos } from './fixtures'

const edt = () => lireExportKosmos(exportKosmos())

describe('import emploi du temps MBN (XML Kosmos)', () => {
  it('reconnaît et lit l\'export : cours, horaires, semaines, annulations, calendrier', () => {
    const texte = exportKosmos()
    expect(estExportKosmos(decoder(new TextEncoder().encode(texte)))).toBe(true)
    const lu = edt()
    expect(lu.uai).toBe('0670001A')
    expect(lu.cours).toHaveLength(3)
    expect(lu.cours[0]).toMatchObject({ id: 'c1', matiere: 'MATHEMATIQUES', classes: ['6E1'], jour: 2, debut: '08:05', fin: '08:55', salle: '104', annulations: [{ semaine: 13, motif: 'Enseignant absent' }] })
    expect(lu.cours[1]).toMatchObject({ groupes: ['6ALLLV2'], classes: ['6E1', '6E2'], debut: '09:00', fin: '09:55' })
    expect(lu.calendrier).toMatchObject({ lundiSemaine0: '2026-08-31', vacances: [{ libelle: 'Vacances de la Toussaint' }], feries: [{ date: '2026-11-11' }] })
    expect(lu.eleves.find((e) => e.nom === 'BENOÎT')?.amenagements).toEqual([{ debut: 0, fin: 45, retires: ['c1'], ajoutes: [] }])
  })

  it('séances du jour : annulation, remplacement, semaines A/B, vacances', () => {
    const ref = appliquerEdt(referentielVide(), edt(), 'schedulesExport.xml')
    const cal = ref.calendrier!
    // mardi 24/11 (semaine 12) : maths + allemand
    expect(seancesDuJour('2026-11-24', ref.cours, ref.seances, cal).map((s) => s.matiere)).toEqual(['MATHEMATIQUES', 'ALLEMAND LV2'])
    // mardi 01/12 (semaine 13) : maths annulé, remplacé par une séance ponctuelle
    const s = seancesDuJour('2026-12-01', ref.cours, ref.seances, cal)
    expect(s.map((x) => [x.id, x.debut])).toEqual([['x7', '08:05'], ['c2@2026-12-01', '09:00']])
    // vacances, férié
    expect(seancesDuJour('2026-10-20', ref.cours, ref.seances, cal)).toEqual([])
    expect(jourSansCours('2026-11-11', cal)).toBe('11 novembre')
    // HVC une semaine sur deux (semaines impaires) : mercredi 02/09 (semaine 0) non, 09/09 (semaine 1) oui
    expect(seancesDuJour('2026-09-02', ref.cours, ref.seances, cal)).toEqual([])
    expect(seancesDuJour('2026-09-09', ref.cours, ref.seances, cal).map((x) => x.matiere)).toEqual(['Heure de Vie de Classe'])
  })

  it('élèves d\'une séance : classe entière, groupe, aménagement individuel', () => {
    const ref = appliquerEdt(referentielVide(), edt(), 'e.xml')
    const [maths, allemand] = seancesDuJour('2026-11-24', ref.cours, ref.seances, ref.calendrier!)
    const w = indexSemaine('2026-11-24', ref.calendrier!)
    expect(elevesDeSeance(maths, ref.eleves, w).map((e) => e.prenom)).toEqual(['Léa']) // Zoé dispensée de ce cours
    expect(elevesDeSeance(allemand, ref.eleves, w).map((e) => e.prenom).sort()).toEqual(['Hugo', 'Léa'])
  })

  it('professeurs : nom mis en forme, ceux sans cours écartés', () => {
    const ref = appliquerEdt(referentielVide(), edt(), 'e.xml')
    expect(ref.profs.map((p) => [p.libelle, p.matieres, p.classes])).toEqual([
      ['DURAND Anne-Sophie', ['ALLEMAND LV2', 'Heure de Vie de Classe'], ['6E1', '6E2']],
      ['MARTIN Paul', ['MATHEMATIQUES'], ['6E1']]
    ])
    expect(ref.cours[0].enseignants).toEqual([ref.profs[1].id])
  })

  it('identifiants internes stables au réimport', () => {
    const a = appliquerEdt(referentielVide(), edt(), 'e')
    expect(a.eleves.map((e) => [e.prenom, e.classe, e.groupes])).toEqual([
      ['Zoé', '6E1', []],
      ['Léa', '6E1', ['6ALLLV2']],
      ['Hugo', '6E2', ['6ALLLV2']],
      ['Edt', '6E2', []]
    ])
    const b = appliquerEdt(a, edt(), 'e2')
    expect(b.eleves.map((e) => e.id)).toEqual(a.eleves.map((e) => e.id))
    expect(b.profs.map((p) => p.id)).toEqual(a.profs.map((p) => p.id))
    expect(b.cours[0].enseignants).toEqual(a.cours[0].enseignants)
  })

  it('refuse un fichier qui n\'est pas un export MBN', () => {
    expect(() => lireExportKosmos('<autre/>')).toThrow(/scheduleExport/)
  })

  it('met en forme les noms', () => {
    expect(nomAffiche('DE LA FONTAINE MARIE-ÈVE')).toBe('De La Fontaine Marie-Ève')
    expect(nomAffiche("N'DIAYE  AWA")).toBe("N'Diaye Awa")
  })

  it("équipe d'un élève pour une fiche : profs et créneaux communs, aménagements compris", () => {
    const ref = appliquerEdt(referentielVide(), edt(), 'e.xml')
    const nom = (id: string) => ref.profs.find((p) => p.id === id)!.libelle
    const lea = ref.eleves.find((e) => e.prenom === 'Léa')!
    const zoe = ref.eleves.find((e) => e.prenom === 'Zoé')!
    expect(equipeDeLEleve(lea, ref, 12).map((x) => [nom(x.profId), x.cours.map((c) => c.matiere)])).toEqual([
      ['DURAND Anne-Sophie', ['ALLEMAND LV2']],
      ['MARTIN Paul', ['MATHEMATIQUES']]
    ])
    expect(equipeDeLEleve(zoe, ref, 12)).toEqual([]) // dispensée de maths, pas en allemand
  })
})
