import { Lock, Printer, Unlock } from 'lucide-react'
import { useState } from 'react'
import { CleSecours } from '../../composants/CleSecours'
import { QrCode } from '../../composants/QrCode'
import { Alerte, Bouton, Carte, Champ, ChampMotDePasse, message } from '../../composants/ui'
import { appel } from '../../lib/api'
import { changerMotDePasse, cleDeSecours, cleExportable, LONGUEUR_MIN, verifierMotDePasse } from '../../lib/compte'
import type { EtatServeur, Role } from '../../shared/types'
import type { PropsGestion } from '../EspaceGestion'
import { Affiche } from './Affiche'

/**
 * Mots de passe des trois profils. Pour en définir un nouveau, le navigateur doit rouvrir la clé d'établissement :
 * on redemande donc le mot de passe de la direction (il n'est jamais conservé).
 */
export function Acces({ etat, session, onEtatChange, onSortir }: PropsGestion) {
  const [cle, setCle] = useState<CryptoKey | null>(null)
  const [mdpActuel, setMdpActuel] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [secours, setSecours] = useState<string | null>(null)
  const [affiche, setAffiche] = useState(false)

  async function deverrouiller(e: React.FormEvent) {
    e.preventDefault()
    setOccupe(true)
    setErreur(null)
    try {
      setCle(await cleExportable(etat, session, mdpActuel))
      setMdpActuel('')
    } catch (e) {
      setErreur(message(e))
    } finally {
      setOccupe(false)
    }
  }

  const lienProfs = `${location.origin}/?profil=prof`
  if (affiche) return <Affiche lien={lienProfs} etablissement={etat.etablissement} onFermer={() => setAffiche(false)} />

  return (
    <div className="space-y-5">
      <Etablissement etat={etat} onEtatChange={onEtatChange} />

      <Carte titre="Adresse pour les professeurs">
        <p className="text-sm text-slate-600">
          À communiquer avec le mot de passe des professeurs : <a className="font-mono text-encre underline break-all" href={lienProfs}>{lienProfs}</a>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <QrCode texte={lienProfs} taille={140} />
          <div className="space-y-2 text-sm text-slate-600">
            <p>À afficher en salle des professeurs ou dans les salles de cours.</p>
            <p>Sur le téléphone, « Ajouter à l'écran d'accueil » crée une icône : la session reste ouverte toute l'année.</p>
            <Bouton variante="secondaire" onClick={() => setAffiche(true)}><Printer className="size-4" /> Affiche à imprimer</Bouton>
          </div>
        </div>
      </Carte>

      {!cle ? (
        <form onSubmit={deverrouiller}>
          <Carte titre={<span className="flex items-center gap-2"><Lock className="size-5" /> Modifier les mots de passe</span>}>
            <p className="mb-3 text-sm text-slate-600">Confirmez votre mot de passe de direction pour modifier les accès ou réafficher la clé de secours.</p>
            <ChampMotDePasse libelle="Mot de passe de la direction" value={mdpActuel} onChange={(e) => setMdpActuel(e.target.value)} autoComplete="current-password" />
            {erreur && <div className="mt-3"><Alerte type="erreur">{erreur}</Alerte></div>}
            <Bouton type="submit" occupe={occupe} disabled={!mdpActuel} className="mt-3">
              <Unlock className="size-4" /> Déverrouiller
            </Bouton>
          </Carte>
        </form>
      ) : (
        <>
          <NouveauMotDePasse
            role="prof"
            titre="Professeurs"
            texte="Changer ce mot de passe déconnecte tous les téléphones des professeurs : il faudra leur communiquer le nouveau."
            cle={cle}
            onFait={onEtatChange}
          />
          <NouveauMotDePasse
            role="pp"
            titre="Professeurs principaux délégués"
            texte={etat.roles.pp?.actif ? 'Délégation active. Changer le mot de passe ou désactiver la délégation déconnecte les PP.' : 'Délégation inactive : définissez un mot de passe pour l\'activer.'}
            cle={cle}
            onFait={onEtatChange}
            desactivable={!!etat.roles.pp?.actif}
          />
          <NouveauMotDePasse
            role="gestion"
            titre="Équipe de direction"
            texte="Après le changement, vous serez déconnecté et devrez utiliser le nouveau mot de passe."
            cle={cle}
            confirmer
            onFait={() => void onSortir('Mot de passe de la direction changé : reconnectez-vous avec le nouveau.')}
          />
          <Carte titre="Clé de secours">
            {secours ? (
              <CleSecours cle={secours} etablissement={etat.etablissement} />
            ) : (
              <Bouton variante="secondaire" onClick={async () => setSecours(await cleDeSecours(cle))}>Afficher la clé de secours</Bouton>
            )}
          </Carte>
        </>
      )}
    </div>
  )
}

function NouveauMotDePasse({
  role,
  titre,
  texte,
  cle,
  onFait,
  confirmer,
  desactivable
}: {
  role: Role
  titre: string
  texte: string
  cle: CryptoKey
  onFait: (e: EtatServeur) => void
  confirmer?: boolean
  desactivable?: boolean
}) {
  const [mdp, setMdp] = useState('')
  const [mdp2, setMdp2] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [retour, setRetour] = useState<{ type: 'succes' | 'erreur'; texte: string } | null>(null)

  async function appliquer(nouveau: string | null) {
    if (nouveau !== null) {
      const pb = verifierMotDePasse(role, nouveau, confirmer ? mdp2 : undefined)
      if (pb) return setRetour({ type: 'erreur', texte: pb })
    }
    setOccupe(true)
    setRetour(null)
    try {
      const e = await changerMotDePasse(cle, role, nouveau)
      setMdp('')
      setMdp2('')
      setRetour({ type: 'succes', texte: nouveau === null ? 'Délégation désactivée.' : 'Nouveau mot de passe enregistré.' })
      onFait(e)
    } catch (e) {
      setRetour({ type: 'erreur', texte: message(e) })
    } finally {
      setOccupe(false)
    }
  }

  return (
    <Carte titre={titre}>
      <p className="mb-3 text-sm text-slate-600">{texte}</p>
      <div className={`grid gap-3 ${confirmer ? 'sm:grid-cols-2' : ''}`}>
        <ChampMotDePasse libelle="Nouveau mot de passe" value={mdp} onChange={(e) => setMdp(e.target.value)} autoComplete="new-password" aide={`${LONGUEUR_MIN[role]} caractères minimum`} />
        {confirmer && <ChampMotDePasse libelle="Confirmation" value={mdp2} onChange={(e) => setMdp2(e.target.value)} autoComplete="new-password" />}
      </div>
      {retour && <div className="mt-3"><Alerte type={retour.type}>{retour.texte}</Alerte></div>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Bouton occupe={occupe} disabled={!mdp} onClick={() => void appliquer(mdp)}>Enregistrer</Bouton>
        {desactivable && (
          <Bouton variante="danger" disabled={occupe} onClick={() => void appliquer(null)}>Désactiver la délégation</Bouton>
        )}
      </div>
    </Carte>
  )
}

function Etablissement({ etat, onEtatChange }: { etat: EtatServeur; onEtatChange: (e: EtatServeur) => void }) {
  const [nom, setNom] = useState(etat.etablissement ?? '')
  const [retour, setRetour] = useState<string | null>(null)
  return (
    <Carte titre="Établissement">
      <div className="flex flex-wrap items-end gap-2">
        <Champ libelle="Nom affiché" value={nom} onChange={(e) => setNom(e.target.value)} className="min-w-60 flex-1" />
        <Bouton
          variante="secondaire"
          disabled={!nom.trim() || nom.trim() === etat.etablissement}
          onClick={async () => {
            try {
              onEtatChange(await appel<EtatServeur>('PUT', 'etablissement', { etablissement: nom.trim() }))
              setRetour('Enregistré.')
            } catch (e) {
              setRetour(message(e))
            }
          }}
        >
          Enregistrer
        </Bouton>
      </div>
      {retour && <p className="mt-2 text-sm text-slate-600">{retour}</p>}
    </Carte>
  )
}
