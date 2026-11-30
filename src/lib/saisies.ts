/** Lecture et enregistrement des saisies des professeurs (chiffrées une à une). */
import { chiffrer, dechiffrer } from '../shared/crypto'
import { contexteSaisie, type Saisie, type SaisieStockee } from '../shared/saisies'
import { appel } from './api'

async function ouvrir(cle: CryptoKey, lignes: SaisieStockee[]): Promise<Saisie[]> {
  const out: Saisie[] = []
  for (const l of lignes) {
    try {
      const s = await dechiffrer<Saisie>(cle, l.donnees, contexteSaisie({ id: l.id, date: l.jour, profId: l.prof_id, eleveId: l.eleve_id }))
      // les colonnes en clair font foi : une ligne déplacée ne se déchiffre pas
      out.push({ ...s, id: l.id, date: l.jour, profId: l.prof_id, eleveId: l.eleve_id })
    } catch {
      // ligne illisible (clé changée) : ignorée
    }
  }
  return out
}

export async function saisiesDuJour(cle: CryptoKey, date: string): Promise<Saisie[]> {
  const r = await appel<{ saisies: SaisieStockee[] }>('POST', 'saisies-lire', { date })
  return ouvrir(cle, r.saisies)
}

export async function saisiesDuProf(cle: CryptoKey, profId: string, depuis: string): Promise<Saisie[]> {
  const r = await appel<{ saisies: SaisieStockee[] }>('POST', 'saisies-lire', { prof: profId, depuis })
  return ouvrir(cle, r.saisies)
}

export async function saisiesDeLaPeriode(cle: CryptoKey, depuis: string, jusqua: string): Promise<Saisie[]> {
  const r = await appel<{ saisies: SaisieStockee[] }>('POST', 'saisies-lire', { depuis, jusqua })
  return ouvrir(cle, r.saisies)
}

export async function enregistrerSaisie(cle: CryptoKey, s: Saisie): Promise<void> {
  const donnees = await chiffrer(cle, s, contexteSaisie(s))
  await appel('PUT', 'saisie', { id: s.id, date: s.date, profId: s.profId, eleveId: s.eleveId, donnees })
}

export const supprimerSaisie = (id: string) => appel('POST', 'saisie-supprimer', { id })

export async function saisiesDeLEleve(cle: CryptoKey, eleveId: string, depuis: string, jusqua: string): Promise<Saisie[]> {
  const r = await appel<{ saisies: SaisieStockee[] }>('POST', 'saisies-lire', { eleve: eleveId, depuis, jusqua })
  return ouvrir(cle, r.saisies)
}

export const compterDonnees = () => appel<{ saisies: number; debut: string | null; fin: string | null }>('GET', 'bilan-donnees')
export const purger = () => appel<{ saisies: number }>('POST', 'purge', { confirmation: 'PURGER' })
