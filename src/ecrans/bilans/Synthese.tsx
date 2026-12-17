import { ChevronLeft, ChevronRight, FileText, Printer } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BarreRepartition, Legende } from '../../composants/Graphiques'
import { Alerte, Bouton, Carte, cx, message } from '../../composants/ui'
import { saisiesDeLaPeriode } from '../../lib/saisies'
import { aujourdhui, type Fiche, type Fiches } from '../../shared/fiches'
import type { Saisie } from '../../shared/saisies'
import { useEstNegative } from '../../lib/etiquettes'
import { bornes, decaler, global, grouperPar, periodesUtiles, type TypePeriode } from '../../shared/synthese'
import type { EleveRef, Referentiel } from '../../shared/types'
import { BilanHebdo, Impression } from './Bilans'
import { Profil } from './Profil'

const TYPES: { id: TypePeriode; libelle: string }[] = [
  { id: 'jour', libelle: 'Jour' },
  { id: 'semaine', libelle: 'Semaine' },
  { id: 'mois', libelle: 'Mois' },
  { id: 'periode', libelle: 'Période' },
  { id: 'annee', libelle: 'Année' }
]
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
/** une fiche concerne la période si elle la recoupe */
const recoupe = (f: Fiche, debut: string, fin: string) => f.debut <= fin && (!f.fin || f.fin >= debut)

export function Synthese({ cle, referentiel: ref, fiches, etablissement }: { cle: CryptoKey; referentiel: Referentiel; fiches: Fiches; etablissement: string | null }) {
  const estNegative = useEstNegative()
  const [type, setType] = useState<TypePeriode>('semaine')
  const [jour, setJour] = useState(aujourdhui())
  const [periode, setPeriode] = useState<string | undefined>(undefined)
  const [classe, setClasse] = useState('')
  const [cache, setCache] = useState<Map<string, Saisie[]>>(new Map())
  const [erreur, setErreur] = useState<string | null>(null)
  const [profil, setProfil] = useState<EleveRef | null>(null)
  const [impression, setImpression] = useState(false)
  const [remarques, setRemarques] = useState(true)

  const b = bornes(type, jour, ref.calendrier, periode)
  const cleCache = `${b.debut}|${b.fin}`
  const saisies = cache.get(cleCache) ?? null
  const eleves = useMemo(() => new Map(ref.eleves.map((e) => [e.id, e])), [ref.eleves])

  useEffect(() => {
    if (cache.has(cleCache)) return
    let actif = true
    setErreur(null)
    saisiesDeLaPeriode(cle, b.debut, b.fin)
      .then((l) => actif && setCache((m) => new Map(m).set(cleCache, l)))
      .catch((e) => actif && setErreur(message(e)))
    return () => {
      actif = false
    }
  }, [cle, cleCache, b.debut, b.fin, cache])

  const filtrees = useMemo(() => (saisies ?? []).filter((s) => !classe || eleves.get(s.eleveId)?.classe === classe), [saisies, classe, eleves])
  const fichesPeriode = fiches.fiches.filter((f) => recoupe(f, b.debut, b.fin) && (!classe || eleves.get(f.eleveId)?.classe === classe))
  const classes = [...new Set(fiches.fiches.map((f) => eleves.get(f.eleveId)?.classe).filter((c): c is string => !!c))].sort((x, y) => x.localeCompare(y, 'fr', { numeric: true }))

  // élèves : ceux qui ont une fiche sur la période (même sans saisie : utile pour repérer un suivi non renseigné)
  const parEleve = useMemo(() => {
    const groupes = new Map(grouperPar(filtrees, (s) => s.eleveId).map((g) => [g.cle, g]))
    const ids = [...new Set([...fichesPeriode.map((f) => f.eleveId), ...groupes.keys()])]
    return ids
      .map((id) => ({ eleve: eleves.get(id), g: groupes.get(id) ?? global([]) }))
      .filter((x): x is { eleve: EleveRef; g: ReturnType<typeof global> } => !!x.eleve)
      .sort((x, y) => (x.eleve.classe ?? '').localeCompare(y.eleve.classe ?? '', 'fr', { numeric: true }) || x.eleve.nom.localeCompare(y.eleve.nom, 'fr'))
  }, [filtrees, fichesPeriode, eleves])

  if (profil)
    return <Profil cle={cle} referentiel={ref} fiches={fiches} eleve={profil} etablissement={etablissement} onFermer={() => setProfil(null)} />

  if (impression && type === 'semaine')
    return (
      <Impression
        titre={`${parEleve.length} bilan${parEleve.length > 1 ? 's' : ''} · ${b.libelle}`}
        onFermer={() => setImpression(false)}
        options={<OptionRemarques valeur={remarques} onChange={setRemarques} />}
      >
        {parEleve.map(({ eleve }) => (
          <BilanHebdo
            key={eleve.id}
            etablissement={etablissement}
            eleve={eleve}
            fiche={fichesPeriode.find((f) => f.eleveId === eleve.id) ?? null}
            saisies={filtrees}
            lundi={b.debut}
            remarques={remarques}
          />
        ))}
      </Impression>
    )

  const g = global(filtrees)
  const parMatiere = grouperPar(filtrees, (s) => capital(s.matiere)).filter((x) => x.total)
  const maxEtiquette = Math.max(...g.etiquettes.map(([, n]) => n), 1)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg bg-slate-100 p-1 text-sm" role="tablist" aria-label="Période">
          {TYPES.map((t) => (
            <button key={t.id} role="tab" aria-selected={type === t.id} onClick={() => setType(t.id)} className={cx('min-h-9 rounded-md px-3', type === t.id ? 'bg-white text-encre shadow' : 'text-slate-600')}>
              {t.libelle}
            </button>
          ))}
        </div>
        {type === 'periode' ? (
          <select
            aria-label="Période de l'année"
            value={b.libelle}
            onChange={(e) => setPeriode(e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            {periodesUtiles(ref.calendrier).map((p) => <option key={p.libelle}>{p.libelle}</option>)}
          </select>
        ) : type !== 'annee' ? (
          <div className="flex items-center gap-1">
            <button aria-label="Précédent" onClick={() => setJour(decaler(type, jour, -1))} className="flex size-11 items-center justify-center rounded-lg hover:bg-slate-100"><ChevronLeft className="size-5" /></button>
            <span className="min-w-48 text-center text-sm font-medium first-letter:uppercase">{b.libelle}</span>
            <button aria-label="Suivant" onClick={() => setJour(decaler(type, jour, 1))} className="flex size-11 items-center justify-center rounded-lg hover:bg-slate-100"><ChevronRight className="size-5" /></button>
            {jour !== aujourdhui() && <Bouton variante="discret" className="text-sm" onClick={() => setJour(aujourdhui())}>Aujourd'hui</Bouton>}
          </div>
        ) : (
          <span className="text-sm font-medium">{b.libelle}</span>
        )}
        <select aria-label="Classe" value={classe} onChange={(e) => setClasse(e.target.value)} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm">
          <option value="">Toutes les classes</option>
          {classes.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {erreur && <Alerte type="erreur">{erreur}</Alerte>}
      {!saisies && !erreur && <p className="text-slate-500">Déchiffrement des saisies…</p>}

      {saisies && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Chiffre valeur={g.total} libelle={`cours renseignés${g.ras ? `, dont ${g.ras} RAS` : ''}${g.absences ? ` · ${g.absences} absence${g.absences > 1 ? 's' : ''}` : ''}`} />
            <Carte className="sm:col-span-2">
              <div className="space-y-3">
                <BarreRepartition r={g.travail} libelle="Travail" />
                <BarreRepartition r={g.comportement} libelle="Comportement" />
                <Legende />
              </div>
            </Carte>
          </div>

          <Carte
            titre="Par élève"
            actions={
              type === 'semaine' && parEleve.length > 0 ? (
                <Bouton variante="secondaire" onClick={() => setImpression(true)}>
                  <Printer className="size-4" /> Bilans de la semaine ({parEleve.length})
                </Bouton>
              ) : undefined
            }
          >
            {parEleve.length ? (
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th className="px-2 py-1 font-medium">Élève</th>
                      <th className="px-2 py-1 text-right font-medium">Cours</th>
                      <th className="px-2 py-1 font-medium">Travail</th>
                      <th className="px-2 py-1 font-medium">Comportement</th>
                      <th className="px-2 py-1 font-medium">Observations</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parEleve.map(({ eleve, g: x }) => (
                      <tr key={eleve.id} className="border-t border-slate-100 hover:bg-slate-50">
                        <td className="px-2 py-1.5">
                          <button onClick={() => setProfil(eleve)} className="flex items-center gap-1 text-left font-medium text-encre hover:underline">
                            <FileText className="size-3.5 shrink-0" /> {eleve.nom} {eleve.prenom}
                          </button>
                          <div className="text-xs text-slate-500">{eleve.classe}</div>
                        </td>
                        <td className={cx('px-2 py-1.5 text-right tabular-nums', !x.total && 'text-amber-700')}>{x.total || 'aucun'}</td>
                        <td className="w-40 px-2 py-1.5"><BarreRepartition r={x.travail} compacte /></td>
                        <td className="w-40 px-2 py-1.5"><BarreRepartition r={x.comportement} compacte /></td>
                        <td className="px-2 py-1.5 text-xs text-slate-600">
                          {[...(x.absences ? [`Absent (${x.absences})`] : []), ...x.etiquettes.filter(([e]) => estNegative(e)).slice(0, 3).map(([e, n]) => `${e} (${n})`)].join(' · ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Aucune fiche sur cette période.</p>
            )}
          </Carte>

          <div className="grid gap-5 lg:grid-cols-2">
            <Carte titre="Par matière">
              {parMatiere.length ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th className="py-1 font-medium">Matière</th>
                      <th className="py-1 text-right font-medium">Cours</th>
                      <th className="py-1 pl-2 font-medium">Travail</th>
                      <th className="py-1 pl-2 font-medium">Comport.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parMatiere.map((x) => (
                      <tr key={x.cle} className="border-t border-slate-100">
                        <td className="py-1.5 pr-2">{x.cle}</td>
                        <td className="py-1.5 text-right tabular-nums">{x.total}</td>
                        <td className="w-28 py-1.5 pl-2"><BarreRepartition r={x.travail} compacte /></td>
                        <td className="w-28 py-1.5 pl-2"><BarreRepartition r={x.comportement} compacte /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-slate-500">Aucune saisie.</p>
              )}
            </Carte>
            <Carte titre="Par type d'observation">
              {g.etiquettes.length ? (
                <ul className="space-y-1.5 text-sm">
                  {g.etiquettes.map(([e, n]) => (
                    <li key={e} className="grid grid-cols-[9rem_1fr_2rem] items-center gap-2">
                      <span className={cx('truncate', !estNegative(e) && 'text-emerald-800')}>{e}</span>
                      <span className="h-2.5 rounded" style={{ width: `${(n / maxEtiquette) * 100}%`, background: estNegative(e) ? '#475569' : '#059669' }} />
                      <span className="text-right tabular-nums text-slate-600">{n}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">Aucune observation.</p>
              )}
            </Carte>
          </div>
        </>
      )}
    </div>
  )
}

function Chiffre({ valeur, libelle }: { valeur: number; libelle: string }) {
  return (
    <Carte>
      <div className="text-3xl font-bold text-encre tabular-nums">{valeur}</div>
      <div className="text-sm text-slate-600">{libelle}</div>
    </Carte>
  )
}

export function OptionRemarques({ valeur, onChange }: { valeur: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" className="size-4" checked={valeur} onChange={(e) => onChange(e.target.checked)} />
      Inclure les phrases écrites par les professeurs
    </label>
  )
}
