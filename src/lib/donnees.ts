/** Lecture et enregistrement des blocs de données chiffrés (référentiel, fiches). */
import { migrer, referentielVide } from '../imports/referentiel'
import { chiffrer, dechiffrer } from '../shared/crypto'
import { fichesVides, type Fiches } from '../shared/fiches'
import type { Referentiel } from '../shared/types'
import { appel } from './api'

export interface Charge<T> {
  valeur: T
  version: number
}

async function charger<T>(cle: CryptoKey, nom: string, vide: () => T, migration: (x: T) => T = (x) => x): Promise<Charge<T>> {
  const r = await appel<{ version: number; donnees: string | null }>('GET', nom)
  if (!r.donnees) return { valeur: vide(), version: 0 }
  return { valeur: migration(await dechiffrer<T>(cle, r.donnees, nom)), version: r.version }
}

async function enregistrer<T>(cle: CryptoKey, nom: string, valeur: T, version: number): Promise<number> {
  const donnees = await chiffrer(cle, valeur, nom)
  return (await appel<{ version: number }>('PUT', nom, { version, donnees })).version
}

export const chargerReferentiel = (cle: CryptoKey) => charger<Referentiel>(cle, 'referentiel', referentielVide, migrer)
export const enregistrerReferentiel = (cle: CryptoKey, ref: Referentiel, version: number) => enregistrer(cle, 'referentiel', ref, version)
export const chargerFiches = (cle: CryptoKey) => charger<Fiches>(cle, 'fiches', fichesVides)
export const enregistrerFiches = (cle: CryptoKey, f: Fiches, version: number) => enregistrer(cle, 'fiches', f, version)
