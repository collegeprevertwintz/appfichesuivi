import { ChevronDown, ChevronUp, Clock, MapPin, RefreshCw, UserRound } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alerte, Bouton, Carte, cx, message } from '../../composants/ui'
import { enregistrerSaisie, saisiesDuJour, saisiesDuProf, supprimerSaisie } from '../../lib/saisies'
import type { Session } from '../../lib/session'
import { FournisseurEtiquettes } from '../../lib/etiquettes'
import { useDonnees } from '../../lib/useDonnees'
import { ajouterJours, enMinutes, jourSansCours, type SeanceDuJour } from '../../shared/edt'
import { aujourdhui, AVANCE, fichesDeLaClasse, fichesDeLaSeance, publicDe, seanceAProposer, seancesDuProf, type Fiche } from '../../shared/fiches'
import type { EleveRef, ProfRef, Referentiel } from '../../shared/types'
import type { Saisie } from '../../shared/saisies'
import { CarteEleve } from './CarteEleve'

const CLE_PROF = 'fiches-suivi/prof'
const lireProf = () => {
  try {
    return localStorage.getItem(CLE_PROF)
  } catch {
    return null
  }
}
const ecrireProf = (id: string | null) => {
  try {
    if (id) localStorage.setItem(CLE_PROF, id)
    else localStorage.removeItem(CLE_PROF)
  } catch {
    // stockage indisponible (navigation privée) : on redemandera le nom
  }
}

/** Heure de Paris « HH:MM ». */
const heureParis = (d: Date) => d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false })
const h = (x: string) => x.replace(':', 'h')
/** Historique relu pour la tendance (jours). */
const HISTORIQUE = 90

/** Espace des professeurs, pensé pour le téléphone : qui suis-je, quel cours, quels élèves suivis. */
export function EspaceProf({ session }: { session: Session }) {
  const d = useDonnees(session.cle)
  const [profId, setProfId] = useState<string | null>(lireProf)

  if (d.erreur)
    return (
      <div className="space-y-3">
        <Alerte type="erreur">{d.erreur}</Alerte>
        <Bouton variante="secondaire" onClick={() => void d.recharger()}>Réessayer</Bouton>
      </div>
    )
  if (!d.ref || !d.fiches) return <p className="text-slate-500">Déchiffrement des données…</p>
  if (!d.ref.profs.length) return <Alerte type="info">L'emploi du temps n'est pas encore importé. Revenez quand l'équipe de direction l'aura fait.</Alerte>

  const prof = d.ref.profs.find((p) => p.id === profId)
  if (!prof)
    return (
      <ChoixProf
        profs={d.ref.profs}
        onChoisir={(id) => {
          ecrireProf(id)
          setProfId(id)
        }}
      />
    )

  return (
    <FournisseurEtiquettes valeur={d.etiquettes}>
      <Saisies
        cle={session.cle}
        ref_={d.ref}
        fiches={d.fiches.fiches}
        prof={prof}
        recharger={d.recharger}
        rechargerFiches={d.rechargerFiches}
        onChangerProf={() => {
          ecrireProf(null)
          setProfId(null)
        }}
      />
    </FournisseurEtiquettes>
  )
}

function ChoixProf({ profs, onChoisir }: { profs: ProfRef[]; onChoisir: (id: string) => void }) {
  const tries = useMemo(() => [...profs].sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr')), [profs])
  const [choix, setChoix] = useState('')
  return (
    <Carte titre="Qui êtes-vous ?">
      <p className="mb-3 text-sm text-slate-600">Choisissez votre nom une seule fois : ce téléphone s'en souviendra.</p>
      <select
        aria-label="Votre nom"
        value={choix}
        onChange={(e) => setChoix(e.target.value)}
        className="block min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base"
      >
        <option value="">Choisir votre nom…</option>
        {tries.map((p) => (
          <option key={p.id} value={p.id}>{p.libelle}</option>
        ))}
      </select>
      <Bouton className="mt-4 w-full" disabled={!choix} onClick={() => onChoisir(choix)}>
        C'est moi
      </Bouton>
      <p className="mt-3 text-xs text-slate-500">Seuls les professeurs qui ont des cours dans l'emploi du temps apparaissent.</p>
    </Carte>
  )
}

export interface Contexte {
  seanceId: string
  titre: string
  matiere: string
  debut: string
  fin: string
  items: { fiche: Fiche; eleve: EleveRef }[]
}

function Saisies({
  cle,
  ref_: ref,
  fiches,
  prof,
  recharger,
  rechargerFiches,
  onChangerProf
}: {
  cle: CryptoKey
  ref_: Referentiel
  fiches: Fiche[]
  prof: ProfRef
  recharger: () => Promise<void>
  rechargerFiches: () => Promise<void>
  onChangerProf: () => void
}) {
  const [maintenant, setMaintenant] = useState(() => new Date())
  const jour = aujourdhui()
  const heure = heureParis(maintenant)
  const minutes = enMinutes(heure)

  const [duJour, setDuJour] = useState<Saisie[] | null>(null)
  const [historique, setHistorique] = useState<Saisie[]>([])
  const [erreur, setErreur] = useState<string | null>(null)
  const [choix, setChoix] = useState<string | null>(null)
  const [manuel, setManuel] = useState(false)
  const dernierChargement = useRef(Date.now())

  const seances = useMemo(() => seancesDuProf(jour, prof.id, ref), [jour, prof.id, ref])

  const chargerSaisies = useCallback(async () => {
    setErreur(null)
    try {
      const [j, hist] = await Promise.all([saisiesDuJour(cle, jour), saisiesDuProf(cle, prof.id, ajouterJours(jour, -HISTORIQUE))])
      setDuJour(j)
      setHistorique(hist)
    } catch (e) {
      setErreur(message(e))
    }
  }, [cle, jour, prof.id])

  useEffect(() => {
    void chargerSaisies()
  }, [chargerSaisies])

  /** Saisies et fiches toujours relues ; emploi du temps (plus lourd) au plus toutes les 30 minutes. */
  const actualiser = useCallback(async () => {
    await chargerSaisies()
    try {
      if (Date.now() - dernierChargement.current > 30 * 60_000) {
        dernierChargement.current = Date.now()
        await recharger()
      } else await rechargerFiches()
    } catch (e) {
      setErreur(message(e))
    }
  }, [chargerSaisies, recharger, rechargerFiches])

  // Le téléphone reste souvent ouvert d'un cours à l'autre : au retour sur la page, on se recale sur l'heure.
  useEffect(() => {
    const tic = setInterval(() => setMaintenant(new Date()), 60_000)
    const retour = () => {
      if (document.visibilityState !== 'visible') return
      setMaintenant(new Date())
      setChoix(null)
      setManuel(false)
      void actualiser()
    }
    document.addEventListener('visibilitychange', retour)
    return () => {
      clearInterval(tic)
      document.removeEventListener('visibilitychange', retour)
    }
  }, [actualiser])

  const nomProf = useMemo(() => new Map(ref.profs.map((p) => [p.id, p.libelle])), [ref.profs])
  // élèves suivis et déjà notés, par cours du jour
  const suivis = useMemo(() => {
    const m = new Map<string, { total: number; faits: number }>()
    for (const s of seances) {
      const items = fichesDeLaSeance(s, prof.id, ref, fiches, jour)
      const faits = items.filter((x) => duJour?.some((d) => d.seanceId === s.id && d.eleveId === x.eleve.id && d.profId === prof.id)).length
      m.set(s.id, { total: items.length, faits })
    }
    return m
  }, [seances, prof.id, ref, fiches, jour, duJour])
  const parDefaut = seanceAProposer(seances, minutes, (s) => suivis.get(s.id) ?? { total: 0, faits: 0 })
  const choisi = choix ?? parDefaut?.id ?? null

  const contexte: Contexte | null = useMemo(() => {
    if (!choisi) return null
    if (choisi.startsWith('manuel:')) {
      const classe = choisi.slice(7)
      const deja = duJour?.find((s) => s.seanceId === choisi && s.profId === prof.id)
      return {
        seanceId: choisi,
        titre: `Classe ${classe}`,
        matiere: prof.matieres[0] ?? '',
        debut: deja?.debut ?? heure,
        fin: deja?.fin ?? heure,
        items: fichesDeLaClasse(classe, ref, fiches, jour)
      }
    }
    const s = seances.find((x) => x.id === choisi)
    if (!s) return null
    return { seanceId: s.id, titre: titreSeance(s), matiere: s.matiere, debut: s.debut, fin: s.fin, items: fichesDeLaSeance(s, prof.id, ref, fiches, jour) }
  }, [choisi, seances, duJour, prof, ref, fiches, jour, heure])

  const mesSaisies = useMemo(() => [...historique.filter((s) => s.date !== jour), ...(duJour ?? []).filter((s) => s.profId === prof.id)], [historique, duJour, jour, prof.id])

  async function sauver(s: Saisie) {
    await enregistrerSaisie(cle, s)
    setDuJour((l) => [...(l ?? []).filter((x) => x.id !== s.id), s])
  }
  async function effacer(id: string) {
    await supprimerSaisie(id)
    setDuJour((l) => (l ?? []).filter((x) => x.id !== id))
  }

  const sansCours = ref.calendrier ? jourSansCours(jour, ref.calendrier) : null
  const dateLongue = new Date(`${jour}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1 truncate font-semibold text-encre">
            <UserRound className="size-4 shrink-0" /> {prof.libelle}
          </div>
          <div className="text-sm text-slate-500 first-letter:uppercase">{dateLongue}</div>
        </div>
        <Bouton variante="discret" className="shrink-0 text-sm" onClick={onChangerProf}>Pas vous ?</Bouton>
      </div>

      {/* cours du jour : le cours en cours est présélectionné, on peut revenir sur les heures précédentes */}
      {seances.length > 0 ? (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Vos cours aujourd'hui">
          {seances.map((s) => {
            const futur = enMinutes(s.debut) - AVANCE > minutes
            const { total, faits } = suivis.get(s.id) ?? { total: 0, faits: 0 }
            const actif = !manuel && choisi === s.id
            return (
              <button
                key={s.id}
                role="tab"
                aria-selected={actif}
                disabled={futur}
                onClick={() => {
                  setManuel(false)
                  setChoix(s.id)
                }}
                className={cx(
                  'min-h-14 shrink-0 rounded-xl border px-3 py-1.5 text-left text-sm',
                  actif ? 'border-encre bg-encre text-white' : 'border-slate-200 bg-white',
                  futur && 'opacity-40'
                )}
              >
                <div className="font-semibold">{h(s.debut)}</div>
                <div className={cx('max-w-28 truncate text-xs', actif ? 'text-white/80' : 'text-slate-500')}>{publicDe(s) || s.matiere}</div>
                <div className={cx('text-xs font-medium', actif ? 'text-white' : !total ? 'text-slate-400' : faits === total ? 'text-emerald-700' : 'text-amber-700')}>
                  {total ? `${faits}/${total} ${faits === total ? '✓' : ''}` : 'aucun suivi'}
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <Alerte type="info">
          {sansCours ? `Pas de cours aujourd'hui (${sansCours}).` : "Aucun cours pour vous aujourd'hui dans l'emploi du temps."} Vous pouvez choisir une classe ci-dessous.
        </Alerte>
      )}

      {erreur && (
        <Alerte type="erreur">
          {erreur}{' '}
          <Bouton variante="discret" onClick={() => void chargerSaisies()}>Réessayer</Bouton>
        </Alerte>
      )}

      {seances.length > 0 && !choisi && !manuel && (
        <p className="text-sm text-slate-600">Votre premier cours commence à {h(seances[0].debut)}. Il sera proposé {AVANCE} minutes avant.</p>
      )}

      {contexte && (
        <section className="space-y-3">
          <div>
            <h1 className="text-lg font-semibold text-encre">{contexte.titre}</h1>
            {!contexte.seanceId.startsWith('manuel:') && (
              <div className="flex flex-wrap items-center gap-x-3 text-sm text-slate-500">
                <span className="flex items-center gap-1"><Clock className="size-3.5" /> {h(contexte.debut)}–{h(contexte.fin)}</span>
                <span>{contexte.matiere.toLowerCase()}</span>
                {seances.find((s) => s.id === contexte.seanceId)?.salle && (
                  <span className="flex items-center gap-1"><MapPin className="size-3.5" /> {seances.find((s) => s.id === contexte.seanceId)?.salle}</span>
                )}
              </div>
            )}
          </div>
          {!duJour && !erreur && <p className="text-slate-500">Chargement des saisies…</p>}
          {duJour && !contexte.items.length && (
            <div className="rounded-xl bg-white p-4 text-slate-600 shadow-sm">
              <p>Aucun élève suivi dans ce cours.</p>
              {seances.some((s) => s.id !== contexte.seanceId && suivis.get(s.id)?.total) && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  Élèves suivis aujourd'hui :
                  {seances
                    .filter((s) => s.id !== contexte.seanceId && suivis.get(s.id)?.total && enMinutes(s.debut) - AVANCE <= minutes)
                    .map((s) => (
                      <Bouton key={s.id} variante="secondaire" className="!min-h-9 !px-3 text-sm" onClick={() => { setManuel(false); setChoix(s.id) }}>
                        {h(s.debut)} · {titreSeance(s)}
                      </Bouton>
                    ))}
                </div>
              )}
            </div>
          )}
          {duJour &&
            contexte.items.map(({ fiche, eleve }) => (
              <CarteEleve
                key={`${contexte.seanceId}/${fiche.id}`}
                fiche={fiche}
                eleve={eleve}
                contexte={contexte}
                profId={prof.id}
                jour={jour}
                existante={duJour.find((s) => s.seanceId === contexte.seanceId && s.eleveId === eleve.id && s.profId === prof.id) ?? null}
                historique={mesSaisies}
                duJour={duJour}
                nomProf={(id) => nomProf.get(id) ?? 'Professeur'}
                onSauver={sauver}
                onEffacer={effacer}
              />
            ))}
        </section>
      )}

      <ChoixClasse
        ref_={ref}
        fiches={fiches}
        jour={jour}
        ouvert={manuel}
        valeur={choisi?.startsWith('manuel:') ? choisi.slice(7) : ''}
        onOuvrir={() => setManuel((m) => !m)}
        onChoisir={(c) => setChoix(c ? `manuel:${c}` : null)}
      />

      <div className="flex justify-center pt-2">
        <Bouton variante="discret" className="text-sm" onClick={() => void actualiser()}>
          <RefreshCw className="size-3.5" /> Actualiser
        </Bouton>
      </div>
    </div>
  )
}

function titreSeance(s: SeanceDuJour): string {
  return publicDe(s) || s.matiere
}

/** Repli quand l'emploi du temps ne correspond pas (cours déplacé, remplacement non saisi…). */
function ChoixClasse({
  ref_: ref,
  fiches,
  jour,
  ouvert,
  valeur,
  onOuvrir,
  onChoisir
}: {
  ref_: Referentiel
  fiches: Fiche[]
  jour: string
  ouvert: boolean
  valeur: string
  onOuvrir: () => void
  onChoisir: (classe: string) => void
}) {
  const parClasse = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of ref.classes) m.set(c, fichesDeLaClasse(c, ref, fiches, jour).length)
    return m
  }, [ref, fiches, jour])
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-3">
      <button onClick={onOuvrir} className="flex min-h-11 w-full items-center justify-between text-left text-sm text-slate-700">
        Pas le bon cours ? Choisir une classe
        {ouvert ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
      </button>
      {ouvert && (
        <select
          aria-label="Classe"
          value={valeur}
          onChange={(e) => onChoisir(e.target.value)}
          className="mt-2 block min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base"
        >
          <option value="">Choisir la classe…</option>
          {[...parClasse.entries()].map(([c, n]) => (
            <option key={c} value={c} disabled={!n}>
              {c} {n ? `· ${n} élève${n > 1 ? 's' : ''} suivi${n > 1 ? 's' : ''}` : '· aucun élève suivi'}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}

