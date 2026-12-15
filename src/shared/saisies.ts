/**
 * Saisie d'un professeur pour un élève suivi, à un cours donné.
 * Le contenu est chiffré dans le navigateur ; le serveur ne voit que le jour et les identifiants internes.
 */

/** 1 = 😊 bien, 2 = 😐 moyen, 3 = ☹️ difficile */
export type Niveau = 1 | 2 | 3

export interface Saisie {
  id: string
  date: string
  eleveId: string
  profId: string
  ficheId: string
  /** séance de l'emploi du temps, ou « manuel:<classe> » quand le professeur a choisi la classe à la main */
  seanceId: string
  matiere: string
  debut: string
  fin: string
  travail: Niveau
  comportement: Niveau
  etiquettes: string[]
  remarque: string
  /** « Rien à signaler » en un clic */
  ras: boolean
  /** Élève absent au cours : pas d'appréciation (travail et comportement ne comptent pas dans les synthèses). */
  absent?: boolean
  le: string
}

/** Ligne telle que stockée sur le serveur. */
export interface SaisieStockee {
  id: string
  jour: string
  prof_id: string
  eleve_id: string
  donnees: string
}

export const NIVEAUX: { n: Niveau; emoji: string; libelle: string; couleur: string }[] = [
  { n: 1, emoji: '😊', libelle: 'Bien', couleur: 'bg-emerald-600' },
  { n: 2, emoji: '😐', libelle: 'Moyen', couleur: 'bg-amber-500' },
  { n: 3, emoji: '☹️', libelle: 'Difficile', couleur: 'bg-red-600' }
]
export const niveau = (n: Niveau) => NIVEAUX[n - 1]

/**
 * Étiquettes courtes proposées pour préciser sans écrire, selon le niveau choisi :
 * Bien → positives, Moyen → moyennes (difficultés légères), Difficile → difficiles (situations sérieuses).
 */
export const ETIQUETTES = {
  travail: {
    positives: ['Travail soigné', 'Participation', 'Progrès', 'Autonome'],
    moyennes: ['Travail incomplet', 'Peu de participation', 'Inattentif', 'Leçon mal sue', 'Matériel incomplet'],
    difficiles: ['Travail non fait', 'Refus de travail', 'Pas de matériel', 'Leçon non sue', 'Aucun investissement']
  },
  comportement: {
    positives: ['Calme', 'Respectueux', 'Aidant'],
    moyennes: ['Bavardages', 'Agitation', "Rappels à l'ordre", 'Retard', 'Distrait les autres'],
    difficiles: ['Insolence', 'Perturbe le cours', 'Téléphone', 'Refus des consignes', 'Exclusion de cours']
  }
} as const

/** Étiquettes proposées pour un champ et un niveau. */
export const etiquettesDuNiveau = (c: Champ, n: Niveau): readonly string[] =>
  n === 1 ? ETIQUETTES[c].positives : n === 2 ? ETIQUETTES[c].moyennes : ETIQUETTES[c].difficiles

/** Anciennes étiquettes négatives (avant la séparation Moyen / Difficile), pour les saisies déjà faites. */
export const ANCIENNES_NEGATIVES = ["Pas d'investissement", 'Inattentif', 'Bavardages', 'Agitation', 'Retard', 'Refus de travail'] as const

export type Champ = keyof typeof ETIQUETTES

/** Contexte de chiffrement d'une saisie : un chiffré ne peut pas être recopié sur une autre ligne. */
export const contexteSaisie = (s: Pick<Saisie, 'id' | 'date' | 'profId' | 'eleveId'>) => `saisie/${s.id}/${s.date}/${s.profId}/${s.eleveId}`

/**
 * Tendance : les `n` dernières saisies du professeur pour cet élève (hors absences), avant le cours en cours,
 * de la plus ancienne à la plus récente.
 */
export function tendance(historique: Saisie[], eleveId: string, profId: string, avant: { date: string; debut: string }, n = 3): Saisie[] {
  return historique
    .filter((s) => !s.absent && s.eleveId === eleveId && s.profId === profId && (s.date < avant.date || (s.date === avant.date && s.debut < avant.debut)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.debut.localeCompare(b.debut))
    .slice(-n)
}

/** Saisie RAS : 😊 partout. */
export const estRas = (s: Pick<Saisie, 'travail' | 'comportement' | 'etiquettes' | 'remarque'>) =>
  s.travail === 1 && s.comportement === 1 && !s.etiquettes.length && !s.remarque.trim()
