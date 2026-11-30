import { CalendarDays, FileUp, KeyRound } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Alerte, Bouton, cx, message } from '../composants/ui'
import { chargerReferentiel, enregistrerReferentiel, type ReferentielCharge } from '../lib/donnees'
import type { Session } from '../lib/session'
import type { EtatServeur, Referentiel } from '../shared/types'
import { Acces } from './gestion/Acces'
import { Calendrier } from './gestion/Calendrier'
import { Imports } from './gestion/Imports'

type Onglet = 'imports' | 'calendrier' | 'acces'
const ONGLETS: { id: Onglet; libelle: string; icone: typeof FileUp }[] = [
  { id: 'imports', libelle: 'Imports', icone: FileUp },
  { id: 'calendrier', libelle: 'Calendrier', icone: CalendarDays },
  { id: 'acces', libelle: 'Accès et mots de passe', icone: KeyRound }
]

export interface PropsGestion {
  etat: EtatServeur
  session: Session
  onEtatChange: (e: EtatServeur) => void
  onSortir: (raison?: string) => Promise<void>
}

export function EspaceGestion(p: PropsGestion) {
  const [onglet, setOnglet] = useState<Onglet>('imports')
  const [charge, setCharge] = useState<ReferentielCharge | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const recharger = useCallback(async () => {
    setErreur(null)
    try {
      setCharge(await chargerReferentiel(p.session.cle))
    } catch (e) {
      setErreur(message(e))
    }
  }, [p.session.cle])

  useEffect(() => {
    void recharger()
  }, [recharger])

  /** Chiffre et enregistre le référentiel ; renvoie la nouvelle version. */
  const enregistrer = useCallback(
    async (ref: Referentiel) => {
      if (!charge) return
      const version = await enregistrerReferentiel(p.session.cle, ref, charge.version)
      setCharge({ ref, version })
    },
    [charge, p.session.cle]
  )

  return (
    <div>
      <nav className="pas-imprimer -mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 px-4">
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            onClick={() => setOnglet(o.id)}
            className={cx(
              'flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium',
              onglet === o.id ? 'border-encre text-encre' : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            <o.icone className="size-4" /> {o.libelle}
          </button>
        ))}
      </nav>
      {erreur && (
        <div className="mb-4">
          <Alerte type="erreur">{erreur}</Alerte>
          <Bouton variante="secondaire" className="mt-2" onClick={() => void recharger()}>Recharger</Bouton>
        </div>
      )}
      {onglet === 'acces' && <Acces {...p} />}
      {onglet !== 'acces' && !charge && !erreur && <p className="text-slate-500">Déchiffrement des données…</p>}
      {onglet === 'imports' && charge && <Imports referentiel={charge.ref} enregistrer={enregistrer} />}
      {onglet === 'calendrier' && charge && <Calendrier referentiel={charge.ref} enregistrer={enregistrer} />}
    </div>
  )
}
