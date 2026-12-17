/** Chargement des données chiffrées d'un espace (référentiel, fiches, étiquettes) et enregistrement avec contrôle de version. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ParametresEtiquettes } from '../shared/etiquettes'
import type { Fiches } from '../shared/fiches'
import type { Referentiel } from '../shared/types'
import { chargerEtiquettes, chargerFiches, chargerReferentiel, enregistrerEtiquettes, enregistrerFiches, enregistrerReferentiel, type Charge } from './donnees'

export interface Donnees {
  ref: Referentiel | null
  fiches: Fiches | null
  etiquettes: ParametresEtiquettes | null
  erreur: string | null
  recharger: () => Promise<void>
  /** relit seulement les fiches et les étiquettes (petits blocs) : pour voir aussitôt une fiche créée par la direction */
  rechargerFiches: () => Promise<void>
  enregistrerRef: (r: Referentiel) => Promise<void>
  enregistrerFiches: (f: Fiches) => Promise<void>
  enregistrerEtiquettes: (p: ParametresEtiquettes) => Promise<void>
}

export function useDonnees(cle: CryptoKey): Donnees {
  const [ref, setRef] = useState<Charge<Referentiel> | null>(null)
  const [fiches, setFiches] = useState<Charge<Fiches> | null>(null)
  const [etiquettes, setEtiquettes] = useState<Charge<ParametresEtiquettes> | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const versions = useRef({ ref: 0, fiches: 0, etiquettes: 0 })

  const recharger = useCallback(async () => {
    setErreur(null)
    try {
      const [r, f, e] = await Promise.all([chargerReferentiel(cle), chargerFiches(cle), chargerEtiquettes(cle)])
      versions.current = { ref: r.version, fiches: f.version, etiquettes: e.version }
      setRef(r)
      setFiches(f)
      setEtiquettes(e)
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e))
    }
  }, [cle])

  useEffect(() => {
    void recharger()
  }, [recharger])

  const rechargerFiches = useCallback(async () => {
    const [f, e] = await Promise.all([chargerFiches(cle), chargerEtiquettes(cle)])
    versions.current.fiches = f.version
    versions.current.etiquettes = e.version
    setFiches(f)
    setEtiquettes(e)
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

  const enregistrerE = useCallback(
    async (p: ParametresEtiquettes) => {
      const version = await enregistrerEtiquettes(cle, p, versions.current.etiquettes)
      versions.current.etiquettes = version
      setEtiquettes({ valeur: p, version })
    },
    [cle]
  )

  return {
    ref: ref?.valeur ?? null,
    fiches: fiches?.valeur ?? null,
    etiquettes: etiquettes?.valeur ?? null,
    erreur,
    recharger,
    rechargerFiches,
    enregistrerRef,
    enregistrerFiches: enregistrerF,
    enregistrerEtiquettes: enregistrerE
  }
}
