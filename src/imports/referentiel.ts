/**
 * Construction du référentiel de l'établissement à partir de l'export XML de l'emploi du temps MBN :
 * élèves (avec groupes et aménagements), professeurs, cours, séances ponctuelles et calendrier.
 * Les identifiants internes sont conservés d'un import à l'autre : fiches et saisies restent rattachées
 * au bon élève et au bon professeur.
 */
import { nomNormalise } from '../shared/edt'
import type { EleveRef, ProfRef, Referentiel } from '../shared/types'
import type { EdtLu } from './kosmos'

const nouvelId = () => crypto.randomUUID()
const trier = (l: string[]) => [...new Set(l)].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))

export function referentielVide(): Referentiel {
  return { version: 3, uai: null, import: null, eleves: [], profs: [], cours: [], seances: [], classes: [], calendrier: null }
}

/** Remet à niveau un référentiel enregistré par une version précédente de l'application (il faut alors réimporter). */
export function migrer(r: Partial<Referentiel> & { version?: number }): Referentiel {
  return r.version === 3 ? (r as Referentiel) : referentielVide()
}

/** « dupont jean-marc » → « Dupont Jean-Marc ». */
export function nomAffiche(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, l: string) => sep + l.toUpperCase())
}

const cleEleve = (e: { nom: string; prenom: string; dateNaissance: string | null }) => `${nomNormalise(e.nom)}|${nomNormalise(e.prenom)}|${e.dateNaissance ?? ''}`

export function appliquerEdt(ref: Referentiel, lu: EdtLu, fichier: string): Referentiel {
  // professeurs : identifiants internes conservés (par identifiant EDT, sinon par nom)
  const profAvantId = new Map(ref.profs.map((p) => [p.edtId, p]))
  const profAvantNom = new Map(ref.profs.map((p) => [nomNormalise(`${p.nom} ${p.prenom}`), p]))
  const interne = new Map<string, string>()
  for (const p of lu.profs) interne.set(p.edtId, profAvantId.get(p.edtId)?.id ?? profAvantNom.get(nomNormalise(`${p.nom} ${p.prenom}`))?.id ?? nouvelId())
  const versInterne = (l: string[]) => l.map((x) => interne.get(x)).filter((x): x is string => !!x)
  const cours = lu.cours.map((c) => ({ ...c, enseignants: versInterne(c.enseignants) }))
  const seances = lu.seances.map((s) => ({ ...s, enseignants: versInterne(s.enseignants) }))

  const profs: ProfRef[] = lu.profs
    .map((p) => {
      const id = interne.get(p.edtId)!
      const siens = cours.filter((c) => c.enseignants.includes(id))
      return {
        id,
        edtId: p.edtId,
        nom: p.nom.toUpperCase(),
        prenom: nomAffiche(p.prenom),
        libelle: [p.nom.toUpperCase(), nomAffiche(p.prenom)].filter(Boolean).join(' '),
        matieres: trier(siens.map((c) => c.matiere)),
        classes: trier(siens.flatMap((c) => c.classes))
      }
    })
    .filter((p) => p.matieres.length)
    .sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'))

  // élèves : identifiants internes conservés (par identifiant EDT, sinon par nom + prénom + date de naissance)
  const eleveAvantId = new Map(ref.eleves.map((e) => [e.edtId, e]))
  const eleveAvantCle = new Map(ref.eleves.map((e) => [cleEleve(e), e]))
  const eleves: EleveRef[] = lu.eleves
    .map((e) => ({
      id: eleveAvantId.get(e.edtId)?.id ?? eleveAvantCle.get(cleEleve(e))?.id ?? nouvelId(),
      edtId: e.edtId,
      nom: e.nom,
      prenom: e.prenom,
      dateNaissance: e.dateNaissance,
      classe: e.classe,
      groupes: e.groupes,
      amenagements: e.amenagements
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))

  return {
    version: 3,
    uai: lu.uai ?? ref.uai,
    import: { fichier, le: new Date().toISOString(), dateExport: lu.dateExport, avertissements: lu.avertissements },
    eleves,
    profs,
    cours,
    seances,
    classes: trier([...eleves.map((e) => e.classe).filter((c): c is string => !!c), ...cours.flatMap((c) => c.classes)]),
    calendrier: lu.calendrier
  }
}

export interface Resume {
  eleves: number
  classes: number
  profs: number
  cours: number
}

export const resume = (ref: Referentiel): Resume => ({ eleves: ref.eleves.length, classes: ref.classes.length, profs: ref.profs.length, cours: ref.cours.length })
