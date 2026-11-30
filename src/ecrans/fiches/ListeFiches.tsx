import { ChevronRight, Plus, Target, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Alerte, Bouton, Carte, cx } from '../../composants/ui'
import { ficheEnCours, type Fiche, type Fiches } from '../../shared/fiches'
import type { Referentiel, Role } from '../../shared/types'
import { EditeurFiche } from './EditeurFiche'

const dateCourte = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

export interface PropsFiches {
  referentiel: Referentiel
  fiches: Fiches
  role: Role
  enregistrer: (f: Fiches) => Promise<void>
  recharger: () => Promise<void>
  versImport?: () => void
}

export function ListeFiches(p: PropsFiches) {
  const { referentiel: ref, fiches } = p
  const [edition, setEdition] = useState<Fiche | 'nouvelle' | null>(null)
  const [classe, setClasse] = useState('')
  const [closes, setCloses] = useState(false)
  const eleves = useMemo(() => new Map(ref.eleves.map((e) => [e.id, e])), [ref.eleves])

  const visibles = useMemo(
    () =>
      fiches.fiches
        .filter((f) => (closes ? !ficheEnCours(f) : ficheEnCours(f)))
        .filter((f) => !classe || eleves.get(f.eleveId)?.classe === classe)
        .sort((a, b) => {
          const ea = eleves.get(a.eleveId)
          const eb = eleves.get(b.eleveId)
          return (ea?.classe ?? '').localeCompare(eb?.classe ?? '', 'fr', { numeric: true }) || (ea?.nom ?? '').localeCompare(eb?.nom ?? '', 'fr')
        }),
    [fiches, closes, classe, eleves]
  )

  if (!ref.eleves.length)
    return (
      <Carte titre="Fiches de suivi">
        <Alerte type="info">
          Aucun emploi du temps n'est importé : les élèves et les professeurs viennent de l'export MBN.{' '}
          {p.versImport ? (
            <Bouton variante="discret" onClick={p.versImport}>Importer l'emploi du temps</Bouton>
          ) : (
            "Demandez à l'équipe de direction de l'importer."
          )}
        </Alerte>
      </Carte>
    )

  if (edition) return <EditeurFiche {...p} fiche={edition === 'nouvelle' ? null : edition} onFermer={() => setEdition(null)} />

  const parClasse = new Map<string, Fiche[]>()
  for (const f of visibles) {
    const c = eleves.get(f.eleveId)?.classe ?? 'Sans classe'
    parClasse.set(c, [...(parClasse.get(c) ?? []), f])
  }
  const classesAvecFiches = [...new Set(fiches.fiches.map((f) => eleves.get(f.eleveId)?.classe).filter((c): c is string => !!c))].sort((a, b) =>
    a.localeCompare(b, 'fr', { numeric: true })
  )
  const nbActives = fiches.fiches.filter((f) => ficheEnCours(f)).length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-encre">Fiches de suivi</h1>
          <p className="text-sm text-slate-500">{nbActives} fiche{nbActives > 1 ? 's' : ''} en cours</p>
        </div>
        <Bouton onClick={() => setEdition('nouvelle')}>
          <Plus className="size-4" /> Nouvelle fiche
        </Bouton>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select value={classe} onChange={(e) => setClasse(e.target.value)} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3">
          <option value="">Toutes les classes</option>
          {classesAvecFiches.map((c) => <option key={c}>{c}</option>)}
        </select>
        <div className="flex rounded-lg bg-slate-100 p-1">
          {[false, true].map((v) => (
            <button key={String(v)} onClick={() => setCloses(v)} className={cx('min-h-9 rounded-md px-3', closes === v ? 'bg-white text-encre shadow' : 'text-slate-600')}>
              {v ? 'Closes' : 'En cours'}
            </button>
          ))}
        </div>
      </div>

      {!visibles.length && <p className="text-slate-500">{closes ? 'Aucune fiche close.' : 'Aucune fiche en cours. Créez-en une avec « Nouvelle fiche ».'}</p>}

      {[...parClasse.entries()].map(([c, l]) => (
        <section key={c}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{c}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {l.map((f) => {
              const e = eleves.get(f.eleveId)
              return (
                <button
                  key={f.id}
                  onClick={() => setEdition(f)}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm hover:border-encre/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{e ? `${e.nom} ${e.prenom}` : 'Élève absent de l\'emploi du temps'}</div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1"><Users className="size-3" /> {f.profs.length} prof{f.profs.length > 1 ? 's' : ''}</span>
                      <span>{f.fin ? `du ${dateCourte(f.debut)} au ${dateCourte(f.fin)}` : `depuis le ${dateCourte(f.debut)}`}</span>
                    </div>
                    {f.objectif && (
                      <div className="mt-1 flex items-start gap-1 text-xs text-slate-600">
                        <Target className="mt-0.5 size-3 shrink-0" /> <span className="line-clamp-2">{f.objectif}</span>
                      </div>
                    )}
                  </div>
                  <ChevronRight className="mt-1 size-4 shrink-0 text-slate-400" />
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
