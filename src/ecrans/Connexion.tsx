import { useState } from 'react'
import { Alerte, Bouton, Carte, Champ, ChampMotDePasse, cx, message } from '../composants/ui'
import { connecter, LONGUEUR_MIN, lireEtat, recuperer, verifierMotDePasse } from '../lib/compte'
import type { Session } from '../lib/session'
import { LIBELLES_ROLES, type EtatServeur, type Role } from '../shared/types'

const ORDRE: Role[] = ['prof', 'pp', 'gestion']
const COURTS: Record<Role, string> = { prof: 'Professeur', pp: 'PP délégué', gestion: 'Direction' }

/** Le profil peut être prérempli par l'adresse (QR code des professeurs : …/?profil=prof). */
function profilDeLAdresse(): Role | null {
  const p = new URLSearchParams(location.search).get('profil')
  return p === 'prof' || p === 'pp' || p === 'gestion' ? p : null
}

export function Connexion({
  etat,
  avis,
  onConnecte,
  onEtatChange
}: {
  etat: EtatServeur
  avis: string | null
  onConnecte: (s: Session) => void
  onEtatChange: (e: EtatServeur) => void
}) {
  const roles = ORDRE.filter((r) => etat.roles[r]?.actif)
  const [role, setRole] = useState<Role>(() => {
    const p = profilDeLAdresse()
    return p && etat.roles[p]?.actif ? p : 'prof'
  })
  const [mdp, setMdp] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [recup, setRecup] = useState(false)

  async function valider(e: React.FormEvent) {
    e.preventDefault()
    setOccupe(true)
    setErreur(null)
    try {
      onConnecte(await connecter(etat, role, mdp))
    } catch (e) {
      setErreur(message(e))
    } finally {
      setOccupe(false)
    }
  }

  if (recup) return <Recuperation onRetour={async (ok) => { setRecup(false); if (ok) { onEtatChange(await lireEtat()); setRole('gestion') } }} />

  return (
    <form onSubmit={valider} className="space-y-4">
      {avis && <Alerte type="attention">{avis}</Alerte>}
      <Carte titre="Connexion">
        <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Profil">
          {roles.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={role === r}
              onClick={() => setRole(r)}
              className={cx('min-h-11 rounded-md px-2 text-sm font-medium', role === r ? 'bg-white text-encre shadow' : 'text-slate-600')}
            >
              {COURTS[r]}
            </button>
          ))}
        </div>
        <ChampMotDePasse
          libelle={`Mot de passe — ${LIBELLES_ROLES[role]}`}
          value={mdp}
          onChange={(e) => setMdp(e.target.value)}
          autoComplete="current-password"
          autoFocus
        />
        {erreur && <div className="mt-3"><Alerte type="erreur">{erreur}</Alerte></div>}
        <Bouton type="submit" occupe={occupe} disabled={!mdp} className="mt-4 w-full">
          Se connecter
        </Bouton>
        {role === 'prof' && <p className="mt-3 text-xs text-slate-500">Sur votre téléphone, la connexion est mémorisée pour l'année : vous n'aurez plus à saisir ce mot de passe.</p>}
      </Carte>
      {role === 'gestion' && (
        <div className="text-center">
          <Bouton type="button" variante="discret" className="text-sm" onClick={() => setRecup(true)}>
            Mot de passe de la direction perdu ?
          </Bouton>
        </div>
      )}
    </form>
  )
}

function Recuperation({ onRetour }: { onRetour: (ok: boolean) => void }) {
  const [cle, setCle] = useState('')
  const [mdp, setMdp] = useState('')
  const [mdp2, setMdp2] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [fait, setFait] = useState(false)

  async function valider(e: React.FormEvent) {
    e.preventDefault()
    const pb = verifierMotDePasse('gestion', mdp, mdp2)
    if (pb) return setErreur(pb)
    setOccupe(true)
    setErreur(null)
    try {
      await recuperer(cle, mdp)
      setFait(true)
    } catch (e) {
      setErreur(message(e))
    } finally {
      setOccupe(false)
    }
  }

  if (fait)
    return (
      <Carte titre="Mot de passe redéfini">
        <Alerte type="succes">Le nouveau mot de passe de la direction est actif. Les anciennes sessions de direction sont fermées.</Alerte>
        <Bouton className="mt-4 w-full" onClick={() => onRetour(true)}>Se connecter</Bouton>
      </Carte>
    )

  return (
    <form onSubmit={valider}>
      <Carte titre="Récupération avec la clé de secours">
        <p className="mb-3 text-sm text-slate-600">Saisissez la clé de secours imprimée à la mise en service, puis choisissez un nouveau mot de passe pour la direction.</p>
        <div className="space-y-3">
          <Champ libelle="Clé de secours" value={cle} onChange={(e) => setCle(e.target.value)} placeholder="ABCD-EFGH-…" autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          <ChampMotDePasse libelle="Nouveau mot de passe de la direction" value={mdp} onChange={(e) => setMdp(e.target.value)} autoComplete="new-password" aide={`${LONGUEUR_MIN.gestion} caractères minimum`} />
          <ChampMotDePasse libelle="Confirmation" value={mdp2} onChange={(e) => setMdp2(e.target.value)} autoComplete="new-password" />
        </div>
        {erreur && <div className="mt-3"><Alerte type="erreur">{erreur}</Alerte></div>}
        <div className="mt-4 flex gap-2">
          <Bouton type="button" variante="secondaire" onClick={() => onRetour(false)}>Annuler</Bouton>
          <Bouton type="submit" occupe={occupe} className="flex-1">Redéfinir le mot de passe</Bouton>
        </div>
      </Carte>
    </form>
  )
}
