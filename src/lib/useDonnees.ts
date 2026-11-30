/** Chargement des données chiffrées d'un espace (référentiel + fiches) et enregistrement avec contrôle de version. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Fiches } from '../shared/fiches'
import type { Referentiel } from '../shared/types'
import { chargerFiches, chargerReferentiel, enregistrerFiches, enregistrerReferentiel, type Charge } from './donnees'

export interface Donnees {
  ref: Referentiel | null
  fiches: Fiches | null
  erreur: string | null
  recharger: () => Promise<void>
  /** relit seulement les fiches (petit bloc) : pour voir aussitôt une fiche créée par la direction */
  rechargerFiches: () => Promise<void>
  enregistrerRef: (r: Referentiel) => Promise<void>
  enregistrerFiches: (f: Fiches) => Promise<void>
}

export function useDonnees(cle: CryptoKey): Donnees {
  const [ref, setRef] = useState<Charge<Referentiel> | null>(null)
  const [fiches, setFiches] = useState<Charge<Fiches> | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const versions = useRef({ ref: 0, fiches: 0 })

  const recharger = useCallback(async () => {
    setErreur(null)
    try {
      const [r, f] = await Promise.all([chargerReferentiel(cle), chargerFiches(cle)])
      versions.current = { ref: r.version, fiches: f.version }
      setRef(r)
      setFiches(f)
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e))
    }
  }, [cle])

  useEffect(() => {
    void recharger()
  }, [recharger])

  const rechargerFiches = useCallback(async () => {
    const f = await chargerFiches(cle)
    versions.current.fiches = f.version
    setFiches(f)
  }, [cle])

  const enregistrerRef = useCallback(
    async (r: Referentiel) => {
      const version = await enregistrerReferentiel(cle, r, versions.current.ref)
      versions.current.ref = version
      setRef({ valeur: r, version })
    },
    [cle]
  )

  const enregistrerF = useCallback(
    async (f: Fiches) => {
      const version = await enregistrerFiches(cle, f, versions.current.fiches)
      versions.current.fiches = version
      setFiches({ valeur: f, version })
    },
    [cle]
  )

  return { ref: ref?.valeur ?? null, fiches: fiches?.valeur ?? null, erreur, recharger, rechargerFiches, enregistrerRef, enregistrerFiches: enregistrerF }
}
