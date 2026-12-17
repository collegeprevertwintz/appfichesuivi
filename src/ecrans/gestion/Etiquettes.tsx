import { Plus, RotateCcw, Undo2, X } from 'lucide-react'
import { useState } from 'react'
import { COULEUR, Visage } from '../../composants/Niveau'
import { Alerte, Bouton, Carte, cx, message } from '../../composants/ui'
import { ajouter, CHAMPS_ETIQUETTES, LONGUEUR_MAX_ETIQUETTE, proposees, reinitialiser, retirer, type ParametresEtiquettes } from '../../shared/etiquettes'
import { NIVEAUX, type Champ, type Niveau } from '../../shared/saisies'

const LIBELLE: Record<Champ, string> = { travail: 'Travail', comportement: 'Comportement' }

/** Réglage des étiquettes proposées aux professeurs, par champ et par niveau (direction seulement). */
export function Etiquettes({ valeur, enregistrer }: { valeur: ParametresEtiquettes; enregistrer: (p: ParametresEtiquettes) => Promise<void> }) {
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [confirmer, setConfirmer] = useState(false)

  async function sauver(p: ParametresEtiquettes | string): Promise<boolean> {
    if (typeof p === 'string') {
      setErreur(p)
      return false
    }
    setOccupe(true)
    setErreur(null)
    try {
      await enregistrer(p)
      return true
    } catch (e) {
      setErreur(message(e))
      return false
    } finally {
      setOccupe(false)
    }
  }

  const retirees = CHAMPS_ETIQUETTES.flatMap((c) => valeur[c].filter((e) => e.retiree).map((e) => ({ ...e, champ: c })))

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-encre">Étiquettes proposées aux professeurs</h2>
        <p className="text-sm text-slate-600">
          Quand un professeur choisit un niveau sur la carte d'un élève, il voit les étiquettes de ce niveau. Les changements sont enregistrés aussitôt et s'affichent chez les professeurs à leur prochaine actualisation.
        </p>
      </div>
      {erreur && <Alerte type="erreur">{erreur}</Alerte>}

      {CHAMPS_ETIQUETTES.map((c) => (
        <Carte key={c} titre={LIBELLE[c]}>
          <div className="grid gap-3 md:grid-cols-3">
            {NIVEAUX.map((n) => (
              <Colonne key={n.n} champ={c} niveau={n.n} libelles={proposees(valeur, c, n.n)} occupe={occupe} onAjouter={(l) => sauver(ajouter(valeur, c, n.n, l))} onRetirer={(l) => void sauver(retirer(valeur, c, l))} onSaisie={() => setErreur(null)} />
            ))}
          </div>
        </Carte>
      ))}

      {retirees.length > 0 && (
        <Carte titre="Étiquettes retirées">
          <p className="mb-2 text-sm text-slate-600">Elles ne sont plus proposées, mais restent dans les saisies déjà faites et dans les synthèses.</p>
          <ul className="flex flex-wrap gap-2">
            {retirees.map((e) => (
              <li key={`${e.champ}/${e.libelle}`} className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1 pr-1 text-sm text-slate-600">
                <Visage n={e.niveau} className="size-5" />
                <span>{e.libelle}</span>
                <span className="text-xs text-slate-400">· {LIBELLE[e.champ].toLowerCase()}</span>
                <button
                  disabled={occupe}
                  onClick={() => void sauver(ajouter(valeur, e.champ, e.niveau, e.libelle))}
                  className="ml-1 flex min-h-8 items-center gap-1 rounded-full px-2 text-xs font-medium text-encre hover:bg-white disabled:opacity-50"
                >
                  <Undo2 className="size-3.5" /> Remettre
                </button>
              </li>
            ))}
          </ul>
        </Carte>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {confirmer ? (
          <>
            <span className="text-sm text-slate-700">Revenir à la liste d'origine ? Vos ajouts seront retirés.</span>
            <Bouton variante="danger" occupe={occupe} onClick={() => void sauver(reinitialiser(valeur)).then(() => setConfirmer(false))}>Oui, revenir</Bouton>
            <Bouton variante="discret" onClick={() => setConfirmer(false)}>Annuler</Bouton>
          </>
        ) : (
          <Bouton variante="discret" className="text-sm" onClick={() => setConfirmer(true)}>
            <RotateCcw className="size-3.5" /> Revenir à la liste d'origine
          </Bouton>
        )}
      </div>
    </div>
  )
}

function Colonne(p: { champ: Champ; niveau: Niveau; libelles: string[]; occupe: boolean; onAjouter: (l: string) => Promise<boolean>; onRetirer: (l: string) => void; onSaisie: () => void }) {
  const [texte, setTexte] = useState('')
  const n = NIVEAUX[p.niveau - 1]
  const id = `nouvelle-${p.champ}-${p.niveau}`
  return (
    <section className="rounded-xl border-2 p-3" style={{ borderColor: `${COULEUR[p.niveau]}55` }} aria-label={`${LIBELLE[p.champ]} : ${n.libelle}`}>
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold" style={{ color: COULEUR[p.niveau] }}>
        <Visage n={p.niveau} /> {n.libelle}
      </h3>
      {p.libelles.length ? (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {p.libelles.map((l) => (
            <li key={l} className="flex items-center rounded-full border border-slate-300 bg-white pl-3 text-sm text-slate-700">
              {l}
              <button
                disabled={p.occupe}
                onClick={() => p.onRetirer(l)}
                aria-label={`Retirer « ${l} »`}
                title="Retirer"
                className="ml-0.5 flex size-8 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-2 text-sm italic text-slate-400">Aucune étiquette</p>
      )}
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          void p.onAjouter(texte).then((ok) => ok && setTexte(''))
        }}
      >
        <label htmlFor={id} className="sr-only">Nouvelle étiquette {LIBELLE[p.champ].toLowerCase()} {n.libelle.toLowerCase()}</label>
        <input
          id={id}
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value)
            p.onSaisie()
          }}
          maxLength={LONGUEUR_MAX_ETIQUETTE}
          placeholder="Nouvelle étiquette"
          className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 text-sm focus:border-encre focus:outline-none focus:ring-2 focus:ring-encre/20"
        />
        <button
          type="submit"
          disabled={p.occupe || !texte.trim()}
          aria-label="Ajouter"
          className={cx('flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-3 text-sm font-medium text-white disabled:opacity-40')}
          style={{ background: COULEUR[p.niveau] === '#f59e0b' ? '#b45309' : COULEUR[p.niveau] }}
        >
          <Plus className="size-4" /> Ajouter
        </button>
      </form>
    </section>
  )
}
