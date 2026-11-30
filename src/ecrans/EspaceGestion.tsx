import { ClipboardList, FileUp, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { Alerte, Bouton, cx } from '../composants/ui'
import type { Session } from '../lib/session'
import { useDonnees } from '../lib/useDonnees'
import type { EtatServeur } from '../shared/types'
import { ListeFiches } from './fiches/ListeFiches'
import { Acces } from './gestion/Acces'
import { Imports } from './gestion/Imports'

type Onglet = 'fiches' | 'imports' | 'acces'
const ONGLETS: { id: Onglet; libelle: string; icone: typeof FileUp; gestion?: boolean }[] = [
  { id: 'fiches', libelle: 'Fiches de suivi', icone: ClipboardList },
  { id: 'imports', libelle: 'Emploi du temps', icone: FileUp, gestion: true },
  { id: 'acces', libelle: 'Accès et mots de passe', icone: KeyRound, gestion: true }
]

export interface PropsGestion {
  etat: EtatServeur
  session: Session
  onEtatChange: (e: EtatServeur) => void
  onSortir: (raison?: string) => Promise<void>
}

/** Espace de la direction (tous les onglets) et des PP délégués (fiches seulement). */
export function EspaceGestion(p: PropsGestion) {
  const gestion = p.session.role === 'gestion'
  const onglets = ONGLETS.filter((o) => gestion || !o.gestion)
  const [onglet, setOnglet] = useState<Onglet>('fiches')
  const d = useDonnees(p.session.cle)

  return (
    <div>
      {onglets.length > 1 && (
        <nav className="pas-imprimer -mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 px-4">
          {onglets.map((o) => (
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
      )}
      {d.erreur && (
        <div className="mb-4">
          <Alerte type="erreur">{d.erreur}</Alerte>
          <Bouton variante="secondaire" className="mt-2" onClick={() => void d.recharger()}>Recharger</Bouton>
        </div>
      )}
      {onglet === 'acces' && <Acces {...p} />}
      {onglet !== 'acces' && (!d.ref || !d.fiches) && !d.erreur && <p className="text-slate-500">Déchiffrement des données…</p>}
      {onglet === 'imports' && d.ref && <Imports referentiel={d.ref} enregistrer={d.enregistrerRef} />}
      {onglet === 'fiches' && d.ref && d.fiches && (
        <ListeFiches
          referentiel={d.ref}
          fiches={d.fiches}
          role={p.session.role}
          enregistrer={d.enregistrerFiches}
          recharger={d.recharger}
          versImport={gestion ? () => setOnglet('imports') : undefined}
        />
      )}
    </div>
  )
}
