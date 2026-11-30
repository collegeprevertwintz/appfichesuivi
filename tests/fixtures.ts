/** Fichiers synthétiques (aucune donnée réelle) : SIECLE et export « cours » MBN. */
import { strToU8, zipSync } from 'fflate'

export interface El { id: string; nom: string; prenom: string; div?: string | null; mef?: string }

const latin1 = (s: string) => new Uint8Array(Buffer.from(s, 'latin1'))

export function xmlEleves(l: El[], annee = 2026, uai = '0670001A') {
  const entete = `<?xml version="1.0" encoding="ISO-8859-15"?><BEE_ELEVES VERSION="5.0"><PARAMETRES><UAJ>${uai}</UAJ><ANNEE_SCOLAIRE>${annee}</ANNEE_SCOLAIRE><DATE_EXPORT>01/09/${annee}</DATE_EXPORT></PARAMETRES>`
  const el = l
    .map((e) => `<ELEVE ELEVE_ID="${e.id}" ELENOET="${e.id}"><NOM_DE_FAMILLE>${e.nom}</NOM_DE_FAMILLE><PRENOM>${e.prenom}</PRENOM><DATE_NAISS>12/03/2013</DATE_NAISS><CODE_SEXE>2</CODE_SEXE><CODE_MEF>${e.mef ?? '10010012110'}</CODE_MEF></ELEVE>`)
    .join('')
  const st = l.filter((e) => e.div).map((e) => `<STRUCTURES_ELEVE ELEVE_ID="${e.id}"><STRUCTURE><CODE_STRUCTURE>${e.div}</CODE_STRUCTURE><TYPE_STRUCTURE>D</TYPE_STRUCTURE></STRUCTURE></STRUCTURES_ELEVE>`).join('')
  return latin1(`${entete}<DONNEES><ELEVES>${el}</ELEVES><OPTIONS></OPTIONS><STRUCTURES>${st}</STRUCTURES></DONNEES></BEE_ELEVES>`)
}

export function xmlNomenclature() {
  return latin1(`<?xml version="1.0" encoding="ISO-8859-15"?><BEE_NOMENCLATURES><PARAMETRES><UAJ>0670001A</UAJ><ANNEE_SCOLAIRE>2026</ANNEE_SCOLAIRE><DATE_EXPORT>01/09/2026</DATE_EXPORT></PARAMETRES><DONNEES>
  <MEFS><MEF CODE_MEF="10010012110"><FORMATION>6EME</FORMATION><LIBELLE_LONG>6EME</LIBELLE_LONG><LIBELLE_EDITION>6ème</LIBELLE_EDITION></MEF>
  <MEF CODE_MEF="16410005110"><FORMATION>6SEGPA</FORMATION><LIBELLE_LONG>6EME SEGPA</LIBELLE_LONG><LIBELLE_EDITION>6ème SEGPA</LIBELLE_EDITION></MEF></MEFS>
  <MATIERES><MATIERE CODE_MATIERE="061300"><LIBELLE_COURT>MATHS</LIBELLE_COURT><LIBELLE_LONG>MATHEMATIQUES</LIBELLE_LONG><LIBELLE_EDITION>Mathématiques</LIBELLE_EDITION></MATIERE></MATIERES>
  </DONNEES></BEE_NOMENCLATURES>`)
}

/** Classeur .xlsx minimal (chaînes en ligne, nombres) : une feuille. */
export function xlsx(lignes: (string | number | null)[][]): Uint8Array {
  const col = (i: number) => String.fromCharCode(65 + i)
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const rows = lignes
    .map((l, r) => `<row r="${r + 1}">${l.map((v, c) => (v === null ? '' : typeof v === 'number' ? `<c r="${col(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${col(c)}${r + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`)).join('')}</row>`)
    .join('')
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="Cours" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${rows}</sheetData></worksheet>`)
  })
}

export const ENTETE_COURS = ['Matière', 'Classes', 'Groupes', 'Enseignants', 'Durée', 'Périodes', 'Fréquence', 'Jour', 'Heure de début', 'Salle', 'Effectif']

export function exportCours() {
  return xlsx([
    ['Export des cours', null],
    ENTETE_COURS,
    ['MATHEMATIQUES', '6A', null, 'MARTIN PAUL', '1h00', 'Année', 'Hebdomadaire', 'lundi', '08h00', 'S12', 26],
    ['FRANCAIS', '6A', null, 'DURAND ANNE-SOPHIE', '1h00', 'Année', 'Sem. A', 'lundi', '09h00', 'S10', 26],
    ['ANGLAIS LV1', '6A, 6B', '6AB_ANG1', 'MARTIN PAUL', '1h00', 'Semestre 1', 'Hebdomadaire', 'mardi', '10h00', 'S11', 14],
    ['VIE DE CLASSE', '6SEGPA', null, 'DURAND ANNE-SOPHIE', '1h00', 'Année', 'Sem. B', 'vendredi', '15h00', 'S10', 12],
    ['ATELIER HABITAT', '6SEGPA', null, 'LEROY MARC', '2h00', 'Année', 'Hebdomadaire', 'jeudi', '13h30', 'ATELIER', 12]
  ])
}
