import type { AmenagementEdt, CalendrierEdt, CoursEdt, SeanceEdt } from './edt'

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
  /** identifiant de l'élève dans l'export de l'emploi du temps */
  edtId: string
  nom: string
  prenom: string
  dateNaissance: string | null
  classe: string | null
  groupes: string[]
  amenagements: AmenagementEdt[]
}

export interface ProfRef {
  id: string
  edtId: string
  nom: string
  prenom: string
  /** « NOM Prénom » */
  libelle: string
  matieres: string[]
  classes: string[]
}

export interface InfoImport {
  fichier: string
  le: string
  dateExport: string | null
  avertissements: string[]
}

/** Données de l'établissement issues de l'export de l'emploi du temps. Stockées chiffrées sur le serveur. */
export interface Referentiel {
  version: 3
  uai: string | null
  import: InfoImport | null
  eleves: EleveRef[]
  profs: ProfRef[]
  cours: CoursEdt[]
  seances: SeanceEdt[]
  classes: string[]
  calendrier: CalendrierEdt | null
}
