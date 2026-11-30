/** Lecture et enregistrement des données chiffrées de l'établissement. */
import { referentielVide } from '../imports/referentiel'
import { REGLAGES_EDT_DEFAUT } from '../shared/edt'
import { chiffrer, dechiffrer } from '../shared/crypto'
import type { Referentiel } from '../shared/types'
import { appel } from './api'

export interface ReferentielCharge {
  ref: Referentiel
  version: number
}

export async function chargerReferentiel(cle: CryptoKey): Promise<ReferentielCharge> {
  const r = await appel<{ version: number; donnees: string | null }>('GET', 'referentiel')
  if (!r.donnees) return { ref: referentielVide(), version: 0 }
  const ref = await dechiffrer<Referentiel>(cle, r.donnees, 'referentiel')
  return { ref: { ...ref, reglages: { ...REGLAGES_EDT_DEFAUT, ...ref.reglages } }, version: r.version }
}

export async function enregistrerReferentiel(cle: CryptoKey, ref: Referentiel, version: number): Promise<number> {
  const donnees = await chiffrer(cle, ref, 'referentiel')
  const r = await appel<{ version: number }>('PUT', 'referentiel', { version, donnees })
  return r.version
}
