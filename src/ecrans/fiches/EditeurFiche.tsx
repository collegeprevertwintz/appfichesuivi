import { ArrowLeft, Check, Clock } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Alerte, Bouton, Carte, Champ, cx, message } from '../../composants/ui'
import { indexSemaine, JOURS, frequence, type CoursEdt } from '../../shared/edt'
import { aujourdhui, equipeDeLEleve, ficheEnCours, type Fiche } from '../../shared/fiches'
import type { EleveRef } from '../../shared/types'
import type { PropsFiches } from './ListeFiches'

const COURT = ['', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
const horaire = (c: CoursEdt) => `${COURT[c.jour]} ${c.debut.replace(':', 'h')}–${c.fin.replace(':', 'h')}`

/**
 * Création (une classe, un ou plusieurs élèves) ou modification d'une fiche.
 * Les professeurs sont proposés d'après l'emploi du temps de l'élève, avec leurs créneaux communs.
 */
export function EditeurFiche({ referentiel: ref, fiches, role, enregistrer, recharger, fiche, onFermer }: PropsFiches & { fiche: Fiche | null; onFermer: () => void }) {
  const creation = !fiche
  const jour = aujourdhui()
  const semaine = ref.calendrier ? Math.max(0, indexSemaine(jour, ref.calendrier)) : 0
  const eleveFiche = fiche ? ref.eleves.find((e) => e.id === fiche.eleveId) ?? null : null

  const [classe, setClasse] = useState(eleveFiche?.classe ?? '')
  const [choisis, setChoisis] = useState<string[]>(fiche ? [fiche.eleveId] : [])
  const [profs, setProfs] = useState<string[] | null>(fiche ? fiche.profs : null)
  const [objectif, setObjectif] = useState(fiche?.objectif ?? '')
  const [debut, setDebut] = useState(fiche?.debut ?? jour)
  const [fin, setFin] = useState(fiche?.fin ?? '')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [confirmer, setConfirmer] = useState(false)

  const elevesClasse = useMemo(() => ref.eleves.filter((e) => e.classe === classe), [ref.eleves, classe])
  const suivis = useMemo(() => new Set(fiches.fiches.filter((f) => ficheEnCours(f) && f.id !== fiche?.id).map((f) => f.eleveId)), [fiches, fiche])
  const selection = choisis.map((id) => ref.eleves.find((e) => e.id === id)).filter((e): e is EleveRef => !!e)
  const equipe = useMemo(() => (selection.length === 1 ? equipeDeLEleve(selection[0], ref, semaine) : []), [selection, ref, semaine])
  const profsCoches = profs ?? equipe.map((x) => x.profId)
  const nomProf = (id: string) => ref.profs.find((p) => p.id === id)?.libelle ?? 'Professeur absent de l’emploi du temps'

  function basculerEleve(id: string) {
    setChoisis((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))
    setProfs(null) // l'équipe proposée change avec l'élève
  }

  async function sauver(modif: (liste: Fiche[]) => Fiche[], apres?: () => void) {
    setOccupe(true)
    setErreur(null)
    try {
      await enregistrer({ ...fiches, fiches: modif(fiches.fiches) })
      apres?.()
      onFermer()
    } catch (e) {
      setErreur(message(e))
      if (/modifiées depuis un autre poste/.test(message(e))) await recharger()
    } finally {
      setOccupe(false)
    }
  }

  function valider() {
    if (!selection.length) return setErreur('Choisissez au moins un élève.')
    if (fin && fin < debut) return setErreur('La date de fin est avant la date de début.')
    const t = new Date().toISOString()
    if (fiche) {
      if (!profsCoches.length) return setErreur('Cochez au moins un professeur.')
      return void sauver((l) => l.map((f) => (f.id === fiche.id ? { ...f, profs: profsCoches, objectif: objectif.trim(), debut, fin: fin || null, modifieLe: t } : f)))
    }
    const nouvelles: Fiche[] = selection.map((e) => ({
      id: crypto.randomUUID(),
      eleveId: e.id,
      // un seul élève : profs choisis ; plusieurs : toute l'équipe de chacun (modifiable ensuite fiche par fiche)
      profs: selection.length === 1 ? profsCoches : equipeDeLEleve(e, ref, semaine).map((x) => x.profId),
      objectif: objectif.trim(),
      debut,
      fin: fin || null,
      creeLe: t,
      creePar: role,
      modifieLe: t
    }))
    if (nouvelles.some((f) => !f.profs.length)) return setErreur("Un élève n'a aucun professeur dans l'emploi du temps : vérifiez l'import.")
    void sauver((l) => [...l, ...nouvelles])
  }

  return (
    <div className="space-y-5">
      <button onClick={onFermer} className="flex min-h-11 items-center gap-1 text-sm text-encre hover:underline">
        <ArrowLeft className="size-4" /> Retour aux fiches
      </button>
      <h1 className="text-xl font-semibold text-encre">
        {creation ? 'Nouvelle fiche de suivi' : `Fiche de ${eleveFiche ? `${eleveFiche.prenom} ${eleveFiche.nom}` : 'un élève absent de l’emploi du temps'}`}
      </h1>

      {creation && (
        <Carte titre="1. Élève(s) à suivre">
          <label className="block max-w-xs">
            <span className="mb-1 block text-sm font-medium text-slate-700">Classe</span>
            <select
              value={classe}
              onChange={(e) => { setClasse(e.target.value); setChoisis([]); setProfs(null) }}
              className="block w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3"
            >
              <option value="">Choisir…</option>
              {ref.classes.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          {classe && (
            <div className="mt-4 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {elevesClasse.map((e) => {
                const deja = suivis.has(e.id)
                const coche = choisis.includes(e.id)
                return (
                  <label key={e.id} className={cx('flex min-h-11 items-center gap-2 rounded-lg px-2', coche ? 'bg-blue-50' : 'hover:bg-slate-50', deja && 'opacity-60')}>
                    <input type="checkbox" className="size-4" checked={coche} disabled={deja} onChange={() => basculerEleve(e.id)} />
                    <span className="text-sm">
                      {e.nom} {e.prenom}
                      {deja && <span className="ml-1 text-xs text-slate-500">(déjà suivi)</span>}
                    </span>
                  </label>
                )
              })}
              {!elevesClasse.length && <p className="text-sm text-slate-500">Aucun élève dans cette classe.</p>}
            </div>
          )}
        </Carte>
      )}

      {selection.length === 1 && (
        <Carte titre={creation ? '2. Professeurs qui complètent la fiche' : 'Professeurs qui complètent la fiche'}>
          <p className="mb-3 text-sm text-slate-600">D'après l'emploi du temps de l'élève (groupes et aménagements compris). Décochez ceux qui ne doivent pas la compléter.</p>
          <div className="divide-y divide-slate-100">
            {equipe.map(({ profId, cours }) => (
              <label key={profId} className="flex items-start gap-3 py-2">
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  checked={profsCoches.includes(profId)}
                  onChange={() => setProfs(profsCoches.includes(profId) ? profsCoches.filter((x) => x !== profId) : [...profsCoches, profId])}
                />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{nomProf(profId)}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {cours.map((c) => (
                      <span key={c.id} className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600" title={`${JOURS[c.jour]} ${c.debut}–${c.fin}${c.salle ? `, salle ${c.salle}` : ''}`}>
                        <Clock className="size-3" /> {horaire(c)} · {c.matiere.toLowerCase()}
                        {frequence(c) && <em className="not-italic text-slate-400">({frequence(c)})</em>}
                      </span>
                    ))}
                  </div>
                </div>
              </label>
            ))}
            {/* professeurs de la fiche qui ne sont plus dans l'équipe (changement d'emploi du temps) */}
            {profsCoches
              .filter((id) => !equipe.some((x) => x.profId === id))
              .map((id) => (
                <label key={id} className="flex items-start gap-3 py-2">
                  <input type="checkbox" className="mt-1 size-4" checked onChange={() => setProfs(profsCoches.filter((x) => x !== id))} />
                  <div>
                    <div className="font-medium">{nomProf(id)}</div>
                    <div className="text-xs text-amber-700">N'a plus cours avec cet élève dans l'emploi du temps.</div>
                  </div>
                </label>
              ))}
          </div>
        </Carte>
      )}
      {creation && selection.length > 1 && (
        <Alerte type="info">
          {selection.length} élèves choisis : une fiche sera créée pour chacun, complétée par tous ses professeurs. Vous pourrez ensuite ajuster chaque fiche.
        </Alerte>
      )}

      {selection.length > 0 && (
        <Carte titre={creation ? '3. Objectif et durée' : 'Objectif et durée'}>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Objectif ou consigne pour les professeurs (facultatif)</span>
            <textarea
              value={objectif}
              onChange={(e) => setObjectif(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="Ex. : venir avec son matériel, rester concentré jusqu'à la fin du cours"
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-encre focus:outline-none focus:ring-2 focus:ring-encre/20"
            />
            <span className="mt-1 block text-xs text-slate-500">Affiché aux professeurs au moment de la saisie.</span>
          </label>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Champ libelle="Début du suivi" type="date" value={debut} onChange={(e) => setDebut(e.target.value)} />
            <Champ libelle="Fin du suivi (facultatif)" type="date" value={fin} onChange={(e) => setFin(e.target.value)} aide="Laissez vide pour un suivi sans date de fin." />
          </div>
        </Carte>
      )}

      {erreur && <Alerte type="erreur">{erreur}</Alerte>}
      <div className="flex flex-wrap gap-2">
        <Bouton occupe={occupe} disabled={!selection.length} onClick={valider}>
          <Check className="size-4" /> {creation ? (selection.length > 1 ? `Créer ${selection.length} fiches` : 'Créer la fiche') : 'Enregistrer'}
        </Bouton>
        <Bouton variante="secondaire" onClick={onFermer} disabled={occupe}>Annuler</Bouton>
        {fiche && ficheEnCours(fiche) && (
          <Bouton variante="secondaire" disabled={occupe} onClick={() => void sauver((l) => l.map((f) => (f.id === fiche.id ? { ...f, fin: jour, modifieLe: new Date().toISOString() } : f)))}>
            Clore le suivi aujourd'hui
          </Bouton>
        )}
        {fiche && (
          <Bouton
            variante="danger"
            disabled={occupe}
            onClick={() => (confirmer ? void sauver((l) => l.filter((f) => f.id !== fiche.id)) : setConfirmer(true))}
          >
            {confirmer ? 'Confirmer la suppression' : 'Supprimer la fiche'}
          </Bouton>
        )}
      </div>
    </div>
  )
}
