import { Check, MessageSquare, Pencil, Target, UserX } from 'lucide-react'
import { useState } from 'react'
import { COULEUR, ICONE, Pastille, Visage } from '../../composants/Niveau'
import { Alerte, Bouton, cx, message } from '../../composants/ui'
import type { Fiche } from '../../shared/fiches'
import { useEtiquettes } from '../../lib/etiquettes'
import { proposees as etiquettesProposees } from '../../shared/etiquettes'
import { NIVEAUX, niveau, tendance, type Champ, type Niveau, type Saisie } from '../../shared/saisies'
import type { EleveRef } from '../../shared/types'
import type { Contexte } from './EspaceProf'

const h = (x: string) => x.replace(':', 'h')
const CHAMPS: { id: Champ; libelle: string; court: string }[] = [
  { id: 'travail', libelle: 'Travail', court: 'T' },
  { id: 'comportement', libelle: 'Comportement', court: 'C' }
]
const Icone = ({ n }: { n: Niveau }) => {
  const I = ICONE[n]
  return <I className="size-7" strokeWidth={2.2} />
}
const Ras = () => (
  <div className="flex items-center gap-1 text-sm font-medium"><Visage n={1} /> RAS</div>
)
const Absent = () => (
  <div className="flex items-center gap-1 text-sm font-medium text-slate-600">
    <span className="inline-flex size-5 items-center justify-center rounded-full bg-slate-500 text-white"><UserX className="size-3.5" strokeWidth={2.4} /></span> Absent
  </div>
)
/** Résumé d'une saisie, quel que soit son type. */
const Detail = ({ s }: { s: Saisie }) => (s.absent ? <Absent /> : s.ras ? <Ras /> : <Resume s={s} />)

interface Props {
  fiche: Fiche
  eleve: EleveRef
  contexte: Contexte
  profId: string
  jour: string
  existante: Saisie | null
  /** saisies passées du professeur (tendance) */
  historique: Saisie[]
  /** toutes les saisies du jour (remarques des collègues) */
  duJour: Saisie[]
  nomProf: (id: string) => string
  onSauver: (s: Saisie) => Promise<void>
  onEffacer: (id: string) => Promise<void>
}

/** Un élève suivi : tendance, saisie en quelques touches, remarques du jour des collègues. */
export function CarteEleve(p: Props) {
  const { eleve, fiche, existante } = p
  const parametres = useEtiquettes()
  const [edition, setEdition] = useState(!existante)
  const [travail, setTravail] = useState<Niveau | null>(existante?.travail ?? null)
  const [comportement, setComportement] = useState<Niveau | null>(existante?.comportement ?? null)
  const [etiquettes, setEtiquettes] = useState<string[]>(existante?.etiquettes ?? [])
  const [remarque, setRemarque] = useState(existante?.remarque ?? '')
  const [voirPhrase, setVoirPhrase] = useState(!!existante?.remarque)
  const [voirJour, setVoirJour] = useState(false)
  const [voirPasse, setVoirPasse] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const niveaux = { travail, comportement }
  const setNiveau = { travail: setTravail, comportement: setComportement }
  const passe = tendance(p.historique, eleve.id, p.profId, { date: p.jour, debut: p.contexte.debut })
  const autres = p.duJour.filter((s) => s.eleveId === eleve.id && s.id !== existante?.id).sort((a, b) => a.debut.localeCompare(b.debut))

  /** étiquettes proposées pour un champ selon le niveau choisi */
  const proposees = (c: Champ): readonly string[] => {
    const n = niveaux[c]
    if (!n) return []
    return etiquettesProposees(parametres, c, n)
  }

  async function enregistrer(mode: 'saisie' | 'ras' | 'absent') {
    const ras = mode === 'ras'
    const absent = mode === 'absent'
    const simple = ras || absent
    const t = simple ? 1 : travail
    const c = simple ? 1 : comportement
    if (!t || !c) return
    const visibles = new Set([...proposees('travail'), ...proposees('comportement')])
    const s: Saisie = {
      id: existante?.id ?? crypto.randomUUID(),
      date: p.jour,
      eleveId: eleve.id,
      profId: p.profId,
      ficheId: fiche.id,
      seanceId: p.contexte.seanceId,
      matiere: p.contexte.matiere,
      debut: p.contexte.debut,
      fin: p.contexte.fin,
      travail: t,
      comportement: c,
      etiquettes: simple ? [] : etiquettes.filter((e) => visibles.has(e)),
      remarque: simple ? '' : remarque.trim(),
      ras,
      ...(absent ? { absent: true } : {}),
      le: new Date().toISOString()
    }
    setOccupe(true)
    setErreur(null)
    try {
      await p.onSauver(s)
      setTravail(absent ? null : s.travail)
      setComportement(absent ? null : s.comportement)
      setEtiquettes(s.etiquettes)
      setRemarque(s.remarque)
      setEdition(false)
    } catch (e) {
      setErreur(message(e))
    } finally {
      setOccupe(false)
    }
  }

  async function effacer() {
    if (!existante) return
    setOccupe(true)
    setErreur(null)
    try {
      await p.onEffacer(existante.id)
      setTravail(null)
      setComportement(null)
      setEtiquettes([])
      setRemarque('')
    } catch (e) {
      setErreur(message(e))
    } finally {
      setOccupe(false)
    }
  }

  return (
    <article className={cx('rounded-2xl border bg-white p-3 shadow-sm', existante && !edition ? (existante.absent ? 'border-slate-300 bg-slate-50' : 'border-emerald-200') : 'border-slate-200')}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">
            {eleve.prenom} {eleve.nom}
          </h2>
          <div className="text-xs text-slate-500">{eleve.classe}</div>
        </div>
        <Tendance passe={passe} ouvert={voirPasse} onBasculer={() => setVoirPasse((v) => !v)} />
      </header>

      {voirPasse && passe.length > 0 && (
        <div className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
          <div className="mb-1 text-xs font-medium text-slate-500">Vos derniers cours avec {eleve.prenom}</div>
          <ul className="space-y-1.5">
            {[...passe].reverse().map((s) => (
              <li key={s.id}>
                <span className="text-xs text-slate-500">
                  {new Date(`${s.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · {h(s.debut)}
                </span>
                <Detail s={s} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {fiche.objectif && (
        <p className="mt-1 flex items-start gap-1 text-sm text-slate-700">
          <Target className="mt-0.5 size-3.5 shrink-0 text-encre" /> {fiche.objectif}
        </p>
      )}

      {existante && !edition ? (
        <div className={cx('mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2', existante.absent ? 'bg-slate-200/70' : 'bg-emerald-50')}>
          <div className="min-w-0 text-sm">
            {existante.absent ? (
              <Absent />
            ) : (
              <>
                <div className="flex items-center gap-1 font-medium text-emerald-800">
                  <Check className="size-4" /> {existante.ras ? 'RAS' : 'Enregistré'}
                </div>
                {!existante.ras && <Resume s={existante} />}
              </>
            )}
          </div>
          <Bouton variante="secondaire" className="shrink-0 !min-h-10 !px-3 text-sm" onClick={() => setEdition(true)}>
            <Pencil className="size-3.5" /> Modifier
          </Bouton>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {CHAMPS.map((c) => (
            <div key={c.id}>
              <div className="mb-1 text-sm font-medium text-slate-700">{c.libelle}</div>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={c.libelle}>
                {NIVEAUX.map((n) => {
                  const actif = niveaux[c.id] === n.n
                  return (
                    <button
                      key={n.n}
                      role="radio"
                      aria-checked={actif}
                      aria-label={`${c.libelle} : ${n.libelle}`}
                      onClick={() => setNiveau[c.id](n.n)}
                      className={cx(
                        'flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border-2 text-xs font-semibold transition-colors',
                        actif ? 'text-white shadow-sm' : 'border-slate-200 bg-white'
                      )}
                      style={actif ? { background: COULEUR[n.n], borderColor: COULEUR[n.n] } : { color: COULEUR[n.n] }}
                    >
                      <Icone n={n.n} />
                      {n.libelle}
                    </button>
                  )
                })}
              </div>
              {proposees(c.id).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {proposees(c.id).map((e) => {
                    const actif = etiquettes.includes(e)
                    return (
                      <button
                        key={e}
                        aria-pressed={actif}
                        onClick={() => setEtiquettes((l) => (actif ? l.filter((x) => x !== e) : [...l, e]))}
                        className={cx('min-h-9 rounded-full border px-3 text-sm', actif ? 'border-encre bg-encre text-white' : 'border-slate-300 bg-white text-slate-700')}
                      >
                        {e}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          ))}

          <div className="flex items-center gap-2">
            {voirPhrase ? (
              <input
                value={remarque}
                onChange={(e) => setRemarque(e.target.value)}
                maxLength={200}
                placeholder="Une phrase (facultatif)"
                aria-label="Remarque"
                className="block min-h-11 w-full min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-base focus:border-encre focus:outline-none focus:ring-2 focus:ring-encre/20"
              />
            ) : (
              <button onClick={() => setVoirPhrase(true)} className="flex min-h-9 flex-1 items-center gap-1 text-sm text-encre">
                <MessageSquare className="size-3.5" /> Ajouter une phrase
              </button>
            )}
            <Bouton variante="secondaire" occupe={occupe} onClick={() => void enregistrer('absent')} className="shrink-0 !min-h-11 !px-3 text-sm !text-slate-700">
              <UserX className="size-4" /> Absent
            </Bouton>
          </div>

          {erreur && <Alerte type="erreur">{erreur}</Alerte>}
          <div className="grid grid-cols-2 gap-2">
            <Bouton variante="secondaire" occupe={occupe} onClick={() => void enregistrer('ras')} className="!border-emerald-500 !text-emerald-800">
              <Visage n={1} /> RAS
            </Bouton>
            <Bouton occupe={occupe} disabled={!travail || !comportement} onClick={() => void enregistrer('saisie')}>
              <Check className="size-4" /> Enregistrer
            </Bouton>
          </div>
          {existante && (
            <div className="flex justify-between">
              <Bouton variante="discret" className="text-sm" onClick={() => setEdition(false)}>Annuler</Bouton>
              <Bouton variante="discret" className="text-sm !text-red-700" disabled={occupe} onClick={() => void effacer()}>Effacer la saisie</Bouton>
            </div>
          )}
        </div>
      )}

      {autres.length > 0 && (
        <div className="mt-2 border-t border-slate-100 pt-2">
          <button onClick={() => setVoirJour((v) => !v)} aria-expanded={voirJour} className="flex min-h-9 items-center gap-2 text-sm font-medium text-encre">
            Aujourd'hui · {autres.length}
            <span className="flex gap-0.5">
              {autres.map((s) => (
                <span key={s.id} className={cx('size-2 rounded-full', s.absent ? 'bg-slate-400' : niveau(Math.max(s.travail, s.comportement) as Niveau).couleur)} />
              ))}
            </span>
          </button>
          {voirJour && (
            <ul className="mt-1 space-y-2">
              {autres.map((s) => (
                <li key={s.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <div className="text-xs text-slate-500">
                    {h(s.debut)} · {s.matiere.toLowerCase()} · {s.profId === p.profId ? 'vous' : p.nomProf(s.profId)}
                  </div>
                  <Detail s={s} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  )
}

function Resume({ s }: { s: Saisie }) {
  return (
    <div className="text-sm text-slate-700">
      <div className="flex flex-wrap gap-1 py-0.5">
        <Pastille n={s.travail} champ="Travail" />
        <Pastille n={s.comportement} champ="Comportement" />
      </div>
      {s.etiquettes.length > 0 && <div className="text-xs text-slate-600">{s.etiquettes.join(' · ')}</div>}
      {s.remarque && <div className="text-xs italic text-slate-600">« {s.remarque} »</div>}
    </div>
  )
}

/** Trois pastilles par champ : les trois derniers cours de ce professeur avec l'élève (de gauche à droite, du plus ancien au plus récent). */
function Tendance({ passe, ouvert, onBasculer }: { passe: Saisie[]; ouvert: boolean; onBasculer: () => void }) {
  if (!passe.length) return null
  const cases = [...Array(3 - passe.length).fill(null), ...passe] as (Saisie | null)[]
  const titre = passe.map((s) => `${new Date(`${s.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} : travail ${niveau(s.travail).libelle}, comportement ${niveau(s.comportement).libelle}`).join(', ')
  return (
    <button
      onClick={onBasculer}
      aria-expanded={ouvert}
      aria-label={`Tendance de vos derniers cours : ${titre}. Toucher pour le détail.`}
      className={cx('-m-1 shrink-0 rounded-lg p-1 text-[10px] leading-none text-slate-500', ouvert ? 'bg-slate-100' : 'hover:bg-slate-50')}
    >
      {CHAMPS.map((c) => (
        <span key={c.id} className="flex items-center justify-end gap-1 py-0.5">
          <span className="w-2">{c.court}</span>
          {cases.map((s, i) => (
            <span key={i} className={cx('size-2.5 rounded-full', s ? niveau(s[c.id]).couleur : 'bg-slate-200')} />
          ))}
        </span>
      ))}
    </button>
  )
}
