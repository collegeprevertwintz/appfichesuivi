import { LogOut } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Alerte, Bouton, message } from './composants/ui'
import { Connexion } from './ecrans/Connexion'
import { EspaceGestion } from './ecrans/EspaceGestion'
import { Initialisation } from './ecrans/Initialisation'
import { appel, definirJeton, quandSessionExpire } from './lib/api'
import { deconnecter, lireEtat } from './lib/compte'
import { lireSession, type Session } from './lib/session'
import { LIBELLES_ROLES, type EtatServeur } from './shared/types'

export function App() {
  const [etat, setEtat] = useState<EtatServeur | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [avis, setAvis] = useState<string | null>(null)

  const sortir = useCallback(async (raison?: string) => {
    await deconnecter()
    setSession(null)
    setAvis(raison ?? null)
  }, [])

  const demarrer = useCallback(async () => {
    setErreur(null)
    try {
      const e = await lireEtat()
      setEtat(e)
      const s = e.initialise ? await lireSession() : null
      if (s) {
        definirJeton(s.jeton)
        try {
          await appel('GET', 'session')
          setSession(s)
        } catch {
          await deconnecter()
        }
      }
    } catch (e) {
      setErreur(message(e))
    }
  }, [])

  useEffect(() => {
    quandSessionExpire(() => void sortir('Votre session a expiré ou le mot de passe a changé : reconnectez-vous.'))
    void demarrer()
  }, [demarrer, sortir])

  if (erreur)
    return (
      <Cadre>
        <Alerte type="erreur">{erreur}</Alerte>
        <Bouton className="mt-4" onClick={() => void demarrer()}>
          Réessayer
        </Bouton>
      </Cadre>
    )
  if (!etat) return <Cadre><p className="text-slate-500">Chargement…</p></Cadre>

  if (!etat.initialise)
    return (
      <Cadre>
        <Initialisation onTermine={() => void demarrer()} />
      </Cadre>
    )

  if (!session)
    return (
      <Cadre etablissement={etat.etablissement}>
        <Connexion etat={etat} avis={avis} onConnecte={(s) => { setAvis(null); setSession(s) }} onEtatChange={setEtat} />
      </Cadre>
    )

  return (
    <Cadre etablissement={etat.etablissement} role={LIBELLES_ROLES[session.role]} onSortir={() => void sortir()} large={session.role !== 'prof'}>
      {session.role === 'gestion' && <EspaceGestion etat={etat} session={session} onEtatChange={setEtat} onSortir={sortir} />}
      {session.role === 'pp' && (
        <Alerte type="info">Connexion réussie. La création des fiches de suivi par les professeurs principaux délégués arrive à l'étape 2.</Alerte>
      )}
      {session.role === 'prof' && <Alerte type="info">Connexion réussie. La saisie sur téléphone arrive à l'étape 3.</Alerte>}
    </Cadre>
  )
}

function Cadre({
  children,
  etablissement,
  role,
  onSortir,
  large
}: {
  children: React.ReactNode
  etablissement?: string | null
  role?: string
  onSortir?: () => void
  large?: boolean
}) {
  return (
    <div className="min-h-dvh">
      <header className="pas-imprimer bg-encre text-white">
        <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-3 ${large ? 'max-w-5xl' : 'max-w-xl'}`}>
          <div className="min-w-0">
            <div className="truncate font-semibold">Fiches de suivi</div>
            {(etablissement || role) && <div className="truncate text-xs text-white/75">{[etablissement, role].filter(Boolean).join(' · ')}</div>}
          </div>
          {onSortir && (
            <button onClick={onSortir} className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm text-white/90 hover:bg-white/10">
              <LogOut className="size-4" /> Déconnexion
            </button>
          )}
        </div>
      </header>
      <main className={`mx-auto px-4 py-6 ${large ? 'max-w-5xl' : 'max-w-xl'}`}>{children}</main>
    </div>
  )
}
