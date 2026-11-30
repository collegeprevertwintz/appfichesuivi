/**
 * Accès à la base Postgres (Neon, créée depuis l'onglet « Storage » de Vercel).
 * La base ne contient que des données chiffrées dans le navigateur, plus les empreintes des mots de passe.
 */
import { neon } from '@neondatabase/serverless'

export type Ligne = Record<string, any>
/** Requête paramétrée ($1, $2…) → lignes. */
export type Requete = (texte: string, params?: unknown[]) => Promise<Ligne[]>

let neonRequete: Requete | null = null

export function baseNeon(): Requete {
  if (neonRequete) return neonRequete
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
  if (!url) throw new Error("Base de données non configurée : ajoutez une base Neon dans l'onglet Storage du projet Vercel.")
  const sql = neon(url)
  neonRequete = (texte, params = []) => sql.query(texte, params) as Promise<Ligne[]>
  return neonRequete
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS config (cle TEXT PRIMARY KEY, valeur JSONB NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS blocs (nom TEXT PRIMARY KEY, donnees TEXT NOT NULL, version INTEGER NOT NULL, modifie_le TIMESTAMPTZ NOT NULL DEFAULT now())`,
  // une ligne par élève, par professeur et par cours ; seuls le jour et les identifiants internes sont en clair
  `CREATE TABLE IF NOT EXISTS saisies (id TEXT PRIMARY KEY, jour TEXT NOT NULL, prof_id TEXT NOT NULL, eleve_id TEXT NOT NULL, donnees TEXT NOT NULL, modifie_le TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS saisies_jour ON saisies (jour)`,
  `CREATE INDEX IF NOT EXISTS saisies_prof ON saisies (prof_id, jour)`
]

const prets = new WeakSet<Requete>()
export async function preparer(q: Requete): Promise<void> {
  if (prets.has(q)) return
  for (const s of SCHEMA) await q(s)
  prets.add(q)
}
