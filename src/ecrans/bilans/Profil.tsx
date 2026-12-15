import { ArrowLeft, FileText, Printer, Target } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BarreRepartition, EvolutionHebdo, Legende } from '../../composants/Graphiques'
import { Pastille } from '../../composants/Niveau'
import { Alerte, Bouton, Carte, message } from '../../composants/ui'
import { saisiesDeLEleve } from '../../lib/saisies'
import { ajouterJours, lundiDe } from '../../shared/edt'
import { aujourdhui, type Fiches } from '../../shared/fiches'
import type { Saisie } from '../../shared/saisies'
import { bornes, dateCourte, dateLongue, global, grouperPar, parSemaine } from '../../shared/synthese'
import type { EleveRef, Referentiel } from '../../shared/types'
import { BilanAnnuel, BilanHebdo, Impression } from './Bilans'
import { OptionRemarques } from './Synthese'

const h = (x: string) => x.replace(':', 'h')
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

/** Profil d'un élève suivi : progression semaine par semaine, répartition par matière, toutes les saisies. */
export function Profil({ cle, referentiel: ref, fiches, eleve, etablissement, onFermer }: { cle: CryptoKey; referentiel: Referentiel; fiches: Fiches; eleve: EleveRef; etablissement: string | null; onFermer: () => void }) {
  const annee = bornes('annee', aujourdhui(), ref.calendrier)
  const [saisies, setSaisies] = useState<Saisie[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [impression, setImpression] = useState<{ type: 'hebdo'; lundi: string } | { type: 'annuel' } | null>(null)
  const [semaine, setSemaine] = useState(lundiDe(aujourdhui()))
  const [remarques, setRemarques] = useState(true)
  const sesFiches = fiches.fiches.filter((f) => f.eleveId === eleve.id).sort((a, b) => a.debut.localeCompare(b.debut))
  const nomProf = useMemo(() => new Map(ref.profs.map((p) => [p.id, p.libelle])), [ref.profs])

  useEffect(() => {
    let actif = true
    saisiesDeLEleve(cle, eleve.id, annee.debut, annee.fin)
      .then((l) => actif && setSaisies(l))
      .catch((e) => actif && setErreur(message(e)))
    return () => {
      actif = false
    }
  }, [cle, eleve.id, annee.debut, annee.fin])

  if (impression && saisies)
    return impression.type === 'hebdo' ? (
      <Impression titre={`Bilan de la semaine du ${dateCourte(impression.lundi)}`} onFermer={() => setImpression(null)} options={<OptionRemarques valeur={remarques} onChange={setRemarques} />}>
        <BilanHebdo
          etablissement={etablissement}
          eleve={eleve}
          fiche={sesFiches.filter((f) => f.debut <= ajouterJours(impression.lundi, 6)).at(-1) ?? null}
          saisies={saisies}
          lundi={impression.lundi}
          remarques={remarques}
        />
      </Impression>
    ) : (
      <Impression titre="Bilan annuel" onFermer={() => setImpression(null)}>
        <BilanAnnuel etablissement={etablissement} eleve={eleve} fiches={sesFiches} saisies={saisies} debut={annee.debut} fin={annee.fin} />
      </Impression>
    )

  const tri = [...(saisies ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.debut.localeCompare(a.debut))
  const debutSuivi = sesFiches[0]?.debut ?? annee.debut
  const finSuivi = [aujourdhui(), ...(saisies ?? []).map((s) => s.date)].sort().at(-1)!
  const semaines = saisies ? parSemaine(saisies, debutSuivi < (saisies[0]?.date ?? debutSuivi) ? debutSuivi : saisies[0]?.date ?? debutSuivi, finSuivi) : []
  const max = Math.max(...semaines.map((w) => w.total), 1)
  const g = global(saisies ?? [])
  const semainesAvecSaisies = [...new Set((saisies ?? []).map((s) => lundiDe(s.date)))].sort().reverse()
  const choixSemaines = semainesAvecSaisies.includes(lundiDe(aujourdhui())) ? semainesAvecSaisies : [lundiDe(aujourdhui()), ...semainesAvecSaisies]

  return (
    <div className="space-y-5">
      <button onClick={onFermer} className="flex min-h-11 items-center gap-1 text-sm text-encre hover:underline">
        <ArrowLeft className="size-4" /> Retour aux synthèses
      </button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-encre">{eleve.prenom} {eleve.nom}</h1>
          <div className="text-sm text-slate-600">{eleve.classe}</div>
          {sesFiches.map((f) => (
            <div key={f.id} className="mt-1 text-sm text-slate-600">
              Suivi depuis le {dateCourte(f.debut)}{f.fin ? ` jusqu'au ${dateCourte(f.fin)}` : ''}
              {f.objectif && <span className="ml-2 inline-flex items-center gap-1"><Target className="size-3.5" /> {f.objectif}</span>}
            </div>
          ))}
        </div>
        {saisies && (
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Semaine du bilan" value={semaine} onChange={(e) => setSemaine(e.target.value)} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm">
              {choixSemaines.map((l) => <option key={l} value={l}>Semaine du {dateCourte(l)}</option>)}
            </select>
            <Bouton variante="secondaire" onClick={() => setImpression({ type: 'hebdo', lundi: semaine })}><Printer className="size-4" /> Bilan de la semaine</Bouton>
            <Bouton variante="secondaire" onClick={() => setImpression({ type: 'annuel' })}><FileText className="size-4" /> Bilan annuel</Bouton>
          </div>
        )}
      </div>

      {erreur && <Alerte type="erreur">{erreur}</Alerte>}
      {!saisies && !erreur && <p className="text-slate-500">Déchiffrement des saisies…</p>}
      {saisies && !saisies.length && <Alerte type="info">Aucune saisie pour cet élève cette année.</Alerte>}

      {saisies && saisies.length > 0 && (
        <>
          <Carte titre={`Progression · ${g.total} cours renseignés${g.absences ? ` · ${g.absences} absence${g.absences > 1 ? 's' : ''}` : ''}`}>
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <BarreRepartition r={g.travail} libelle="Travail (année)" />
              <BarreRepartition r={g.comportement} libelle="Comportement (année)" />
            </div>
            <div className="space-y-4">
              <Legende />
              <EvolutionHebdo semaines={semaines} champ="travail" titre="Travail, semaine par semaine" max={max} />
              <EvolutionHebdo semaines={semaines} champ="comportement" titre="Comportement, semaine par semaine" max={max} />
            </div>
          </Carte>

          <Carte titre="Par matière">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1 font-medium">Matière</th>
                  <th className="py-1 text-right font-medium">Cours</th>
                  <th className="py-1 pl-2 font-medium">Travail</th>
                  <th className="py-1 pl-2 font-medium">Comportement</th>
                </tr>
              </thead>
              <tbody>
                {grouperPar(saisies, (s) => capital(s.matiere)).map((x) => (
                  <tr key={x.cle} className="border-t border-slate-100">
                    <td className="py-1.5 pr-2">{x.cle}</td>
                    <td className="py-1.5 text-right tabular-nums">{x.total}</td>
                    <td className="py-1.5 pl-2"><BarreRepartition r={x.travail} /></td>
                    <td className="py-1.5 pl-2"><BarreRepartition r={x.comportement} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Carte>

          <Carte titre="Toutes les saisies">
            <ul className="divide-y divide-slate-100">
              {tri.map((s, i) => (
                <li key={s.id} className="py-2 text-sm">
                  {(i === 0 || tri[i - 1].date !== s.date) && <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{dateLongue(s.date)}</div>}
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <span className="tabular-nums text-slate-500">{h(s.debut)}</span>
                    <span>{capital(s.matiere)}</span>
                    <span className="text-slate-500">{nomProf.get(s.profId) ?? 'Professeur'}</span>
                    {s.absent ? (
                      <span className="font-medium text-slate-600">Absent</span>
                    ) : (
                      <span className="flex gap-1"><Pastille n={s.travail} champ="Travail" /><Pastille n={s.comportement} champ="Comportement" /></span>
                    )}
                    {s.ras && <span className="text-emerald-700">RAS</span>}
                  </div>
                  {(s.etiquettes.length > 0 || s.remarque) && (
                    <div className="text-slate-700">
                      {s.etiquettes.join(' · ')}
                      {s.remarque && <span className="italic"> « {s.remarque} »</span>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Carte>
        </>
      )}
    </div>
  )
}
