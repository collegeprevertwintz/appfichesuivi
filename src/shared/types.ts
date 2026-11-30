import type { CoursEdt, ReglagesEdt } from './edt'

/** Les trois profils de connexion, chacun avec son mot de passe. */
export type Role = 'gestion' | 'pp' | 'prof'

export const LIBELLES_ROLES: Record<Role, string> = {
  gestion: 'Équipe de direction',
  pp: 'Professeur principal délégué',
  prof: 'Professeur'
}

/** Paramètres publics d'un rôle : de quoi dériver la clé à partir du mot de passe. */
export interface RolePublic {
  sel: string
  iterations: number
  actif: boolean
}

/** Ce que le navigateur envoie pour créer ou changer le mot de passe d'un rôle (jamais le mot de passe lui-même). */
export interface RoleSecret {
  sel: string
  iterations: number
  /** jeton d'authentification dérivé du mot de passe (le serveur n'en garde qu'une empreinte) */
  auth: string
  /** clé de l'établissement chiffrée par la clé dérivée du mot de passe */
  cle: string
}

export interface EtatServeur {
  initialise: boolean
  etablissement: string | null
  roles: Partial<Record<Role, RolePublic>>
}

export interface EleveRef {
  /** identifiant interne stable (aléatoire), seul identifiant qui apparaîtra en clair côté serveur */
  id: string
  siecleId: string
  nom: string
  prenom: string
  classe: string | null
  sexe: 'M' | 'F' | null
  dateNaissance: string | null
  formation: string | null
}

export interface ProfRef {
  id: string
  /** nom tel qu'il figure dans l'export de l'emploi du temps (« NOM PRÉNOM ») */
  nomEdt: string
  /** nom affiché (« Nom Prénom ») */
  nom: string
  matieres: string[]
  classes: string[]
}

export interface InfoImport {
  fichier: string
  le: string
  dateExport?: string | null
  avertissements?: string[]
}

/** Données de l'établissement issues des imports. Stockées chiffrées sur le serveur. */
export interface Referentiel {
  version: 1
  uai: string | null
  annee: string | null
  imports: { eleves?: InfoImport; nomenclature?: InfoImport; edt?: InfoImport }
  eleves: EleveRef[]
  profs: ProfRef[]
  cours: CoursEdt[]
  classes: string[]
  mefs: Record<string, string>
  reglages: ReglagesEdt
}
