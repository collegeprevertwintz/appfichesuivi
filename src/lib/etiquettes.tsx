/** Étiquettes réglées par la direction, partagées avec les écrans (carte élève, synthèses, bilans). */
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { classeur, etiquettesParDefaut, type ParametresEtiquettes } from '../shared/etiquettes'

const Contexte = createContext<ParametresEtiquettes>(etiquettesParDefaut())

export function FournisseurEtiquettes({ valeur, children }: { valeur: ParametresEtiquettes | null; children: ReactNode }) {
  const v = useMemo(() => valeur ?? etiquettesParDefaut(), [valeur])
  return <Contexte.Provider value={v}>{children}</Contexte.Provider>
}

export const useEtiquettes = () => useContext(Contexte)

/** Étiquette orange ou rouge (« à surveiller ») d'après les réglages en cours. */
export function useEstNegative() {
  const p = useContext(Contexte)
  return useMemo(() => classeur(p), [p])
}
