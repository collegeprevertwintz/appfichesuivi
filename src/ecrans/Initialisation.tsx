import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { CleSecours } from '../composants/CleSecours'
import { Alerte, Bouton, Carte, Champ, ChampMotDePasse, message } from '../composants/ui'
import { initialiser, LONGUEUR_MIN, verifierMotDePasse } from '../lib/compte'

/** Premier lancement : nom de l'établissement, trois mots de passe, puis impression de la clé de secours. */
export function Initialisation({ onTermine }: { onTermine: () => void }) {
  const [f, setF] = useState({ etablissement: '', gestion: '', gestion2: '', prof: '', pp: '' })
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [cle, setCle] = useState<string | null>(null)
  const [note, setNote] = useState(false)
  const maj = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  async function valider(e: React.FormEvent) {
    e.preventDefault()
    const pb =
      (!f.etablissement.trim() && "Indiquez le nom de l'établissement.") ||
      (verifierMotDePasse('gestion', f.gestion, f.gestion2) && `Mot de passe de la direction : ${verifierMotDePasse('gestion', f.gestion, f.gestion2)}`) ||
      (verifierMotDePasse('prof', f.prof) && `Mot de passe des professeurs : ${verifierMotDePasse('prof', f.prof)}`) ||
      (f.pp && verifierMotDePasse('pp', f.pp) && `Mot de passe des PP délégués : ${verifierMotDePasse('pp', f.pp)}`) ||
      (new Set([f.gestion, f.prof, f.pp].filter(Boolean)).size !== [f.gestion, f.prof, f.pp].filter(Boolean).length && 'Les mots de passe doivent être tous différents.')
    if (pb) return setErreur(pb)
    setErreur(null)
    setOccupe(true)
    try {
      setCle(await initialiser({ etablissement: f.etablissement.trim(), gestion: f.gestion, prof: f.prof, pp: f.pp || null }))
    } catch (e) {
      setErreur(message(e))
    } finally {
      setOccupe(false)
    }
  }

  if (cle)
    return (
      <div className="space-y-4">
        <Alerte type="succes">L'application est prête. Il reste une étape importante.</Alerte>
        <Carte titre="Imprimez la clé de secours">
          <p className="pas-imprimer mb-4 text-sm text-slate-600">
            Les données sont chiffrées avec une clé que seul votre navigateur connaît. Si le mot de passe de la direction est perdu,
            cette clé de secours est le seul moyen de récupérer l'accès. Elle n'est affichée qu'ici : imprimez-la ou recopiez-la maintenant.
          </p>
          <CleSecours cle={cle} etablissement={f.etablissement.trim()} />
          <label className="pas-imprimer mt-5 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 size-4" checked={note} onChange={(e) => setNote(e.target.checked)} />
            J'ai imprimé ou recopié la clé de secours et je la range en lieu sûr.
          </label>
          <Bouton className="pas-imprimer mt-4 w-full" disabled={!note} onClick={onTermine}>
            Continuer vers la connexion
          </Bouton>
        </Carte>
      </div>
    )

  return (
    <form onSubmit={valider} className="space-y-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-1 size-8 shrink-0 text-encre" />
        <div>
          <h1 className="text-xl font-semibold text-encre">Mise en service</h1>
          <p className="text-sm text-slate-600">
            Trois mots de passe donnent accès à l'application. Ils servent aussi à chiffrer les données dans le navigateur :
            le serveur ne stocke que des données illisibles.
          </p>
        </div>
      </div>
      <Carte>
        <Champ libelle="Nom de l'établissement" value={f.etablissement} onChange={maj('etablissement')} placeholder="Collège …" autoFocus />
      </Carte>
      <Carte titre="Équipe de direction">
        <p className="mb-3 text-sm text-slate-600">Chef d'établissement, adjoint, CPE, directeur de SEGPA : imports, réglages, fiches et synthèses.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChampMotDePasse libelle="Mot de passe" value={f.gestion} onChange={maj('gestion')} autoComplete="new-password" aide={`${LONGUEUR_MIN.gestion} caractères minimum`} />
          <ChampMotDePasse libelle="Confirmation" value={f.gestion2} onChange={maj('gestion2')} autoComplete="new-password" />
        </div>
      </Carte>
      <Carte titre="Professeurs">
        <p className="mb-3 text-sm text-slate-600">Mot de passe commun, saisi une fois sur le téléphone : il permet de compléter les fiches.</p>
        <ChampMotDePasse libelle="Mot de passe des professeurs" value={f.prof} onChange={maj('prof')} autoComplete="new-password" aide={`${LONGUEUR_MIN.prof} caractères minimum`} />
      </Carte>
      <Carte titre="Professeurs principaux délégués (facultatif)">
        <p className="mb-3 text-sm text-slate-600">Mot de passe commun aux PP qui ont délégation pour créer des fiches et consulter les synthèses. Vous pourrez le définir plus tard.</p>
        <ChampMotDePasse libelle="Mot de passe des PP délégués" value={f.pp} onChange={maj('pp')} autoComplete="new-password" />
      </Carte>
      {erreur && <Alerte type="erreur">{erreur}</Alerte>}
      <Bouton type="submit" occupe={occupe} className="w-full">
        {occupe ? 'Chiffrement en cours…' : "Mettre l'application en service"}
      </Bouton>
    </form>
  )
}
