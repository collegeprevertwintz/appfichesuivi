import { ArrowLeft, Printer } from 'lucide-react'
import type { ReactNode } from 'react'
import { BarreRepartition, EvolutionHebdo, Legende } from '../../composants/Graphiques'
import { Pastille } from '../../composants/Niveau'
import { Bouton } from '../../composants/ui'
import { ajouterJours, JOURS, jourSemaine } from '../../shared/edt'
import type { Fiche } from '../../shared/fiches'
import type { Saisie } from '../../shared/saisies'
import { useEstNegative } from '../../lib/etiquettes'
import { chronologique, dateCourte, global, grouperPar, parSemaine } from '../../shared/synthese'
import type { EleveRef } from '../../shared/types'

const h = (x: string) => x.replace(':', 'h')
const dateLongueAnnee = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

/** Écran d'impression : barre d'outils (non imprimée) puis une page A4 par bilan. « Imprimer » permet aussi d'enregistrer en PDF. */
export function Impression({ titre, onFermer, children, options }: { titre: string; onFermer: () => void; children: ReactNode; options?: ReactNode }) {
  return (
    <div>
      <div className="pas-imprimer mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Bouton variante="secondaire" onClick={onFermer}><ArrowLeft className="size-4" /> Retour</Bouton>
          <Bouton onClick={() => window.print()}><Printer className="size-4" /> Imprimer ou enregistrer en PDF</Bouton>
          <span className="text-sm text-slate-600">{titre}</span>
        </div>
        {options}
        <p className="text-xs text-slate-500">Dans la fenêtre d'impression, choisissez « Enregistrer au format PDF » pour obtenir un fichier.</p>
      </div>
      <div className="space-y-6">{children}</div>
    </div>
  )
}

function Page({ children }: { children: ReactNode }) {
  return <section className="page-bilan mx-auto max-w-[210mm] rounded-xl border border-slate-200 bg-white p-8 text-[13px] leading-snug text-slate-900 shadow-sm">{children}</section>
}

function Entete({ etablissement, titre, sousTitre, eleve }: { etablissement: string | null; titre: string; sousTitre: string; eleve: EleveRef }) {
  return (
    <header className="mb-4 border-b-2 border-encre pb-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wide text-slate-500">{etablissement}</div>
          <h2 className="text-xl font-bold text-encre">{titre}</h2>
          <div className="text-sm text-slate-700">{sousTitre}</div>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold">{eleve.nom} {eleve.prenom}</div>
          <div className="text-sm text-slate-700">Classe : {eleve.classe ?? '—'}</div>
        </div>
      </div>
    </header>
  )
}

const Niv = ({ n }: { n: 1 | 2 | 3 }) => <Pastille n={n} />

/** Bilan d'une semaine, à faire signer par la famille. */
export function BilanHebdo({ etablissement, eleve, fiche, saisies, lundi, remarques }: { etablissement: string | null; eleve: EleveRef; fiche: Fiche | null; saisies: Saisie[]; lundi: string; remarques: boolean }) {
  const fin = ajouterJours(lundi, 6)
  const l = chronologique(saisies.filter((s) => s.eleveId === eleve.id && s.date >= lundi && s.date <= fin))
  const g = global(l)
  return (
    <Page>
      <Entete etablissement={etablissement} titre="Fiche de suivi" sousTitre={`Semaine du ${dateLongueAnnee(lundi)} au ${dateLongueAnnee(ajouterJours(lundi, 4))}`} eleve={eleve} />
      {fiche?.objectif && (
        <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2"><strong>Objectif :</strong> {fiche.objectif}</p>
      )}
      {l.length ? (
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-300 text-xs uppercase text-slate-500">
              <th className="py-1 pr-2">Jour</th>
              <th className="py-1 pr-2">Heure</th>
              <th className="py-1 pr-2">Matière</th>
              <th className="py-1 pr-2">Travail</th>
              <th className="py-1 pr-2">Comportement</th>
              <th className="py-1">Observations</th>
            </tr>
          </thead>
          <tbody>
            {l.map((s, i) => {
              const nouveauJour = i === 0 || l[i - 1].date !== s.date
              const obs = [...s.etiquettes, ...(remarques && s.remarque ? [`« ${s.remarque} »`] : [])].join(' · ')
              return (
                <tr key={s.id} className={nouveauJour && i ? 'border-t border-slate-300' : 'border-t border-slate-100'}>
                  <td className="py-1 pr-2 align-top">{nouveauJour ? `${capital(JOURS[jourSemaine(s.date)])} ${dateCourte(s.date)}` : ''}</td>
                  <td className="py-1 pr-2 align-top tabular-nums">{h(s.debut)}</td>
                  <td className="py-1 pr-2 align-top">{capital(s.matiere)}</td>
                  {s.absent ? (
                    <td colSpan={3} className="py-1 align-top font-medium text-slate-600">Absent</td>
                  ) : (
                    <>
                      <td className="py-1 pr-2 align-top"><Niv n={s.travail} /></td>
                      <td className="py-1 pr-2 align-top"><Niv n={s.comportement} /></td>
                      <td className="py-1 align-top text-slate-700">{s.ras ? 'RAS' : obs}</td>
                    </>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : (
        <p className="py-6 text-center text-slate-500">Aucune saisie cette semaine.</p>
      )}

      {g.total > 0 && (
        <div className="garder-ensemble mt-4 grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-3">
          <BarreRepartition r={g.travail} libelle={`Travail (${g.total} cours)`} />
          <BarreRepartition r={g.comportement} libelle={`Comportement (${g.total} cours)`} />
        </div>
      )}
      {g.absences > 0 && <p className="mt-2 text-sm text-slate-600">Absent à {g.absences} cours cette semaine.</p>}

      <div className="garder-ensemble mt-6 grid grid-cols-3 gap-3">
        {['Signature des responsables légaux', "Signature de l'élève", 'Visa du professeur principal ou du CPE'].map((t) => (
          <div key={t} className="h-24 rounded-lg border border-slate-400 p-2 text-xs text-slate-600">{t}</div>
        ))}
      </div>
    </Page>
  )
}

/** Bilan de l'année d'un élève (archive avant la purge). */
export function BilanAnnuel({ etablissement, eleve, fiches, saisies, debut, fin }: { etablissement: string | null; eleve: EleveRef; fiches: Fiche[]; saisies: Saisie[]; debut: string; fin: string }) {
  const estNegative = useEstNegative()
  const l = chronologique(saisies.filter((s) => s.eleveId === eleve.id))
  const g = global(l)
  const premiere = l[0]?.date ?? fiches.map((f) => f.debut).sort()[0] ?? debut
  const derniere = l.at(-1)?.date ?? fin
  const semaines = parSemaine(l, premiere, derniere)
  const max = Math.max(...semaines.map((w) => w.total), 1)
  const parMois = grouperPar(l, (s) => s.date.slice(0, 7)).sort((a, b) => a.cle.localeCompare(b.cle))
  const parMatiere = grouperPar(l, (s) => capital(s.matiere))
  const remarques = l.filter((s) => s.remarque)
  return (
    <Page>
      <Entete etablissement={etablissement} titre="Bilan annuel du suivi" sousTitre={`Du ${dateLongueAnnee(premiere)} au ${dateLongueAnnee(derniere)}`} eleve={eleve} />
      {fiches.map((f) => (
        <p key={f.id} className="text-sm">
          Suivi du {dateLongueAnnee(f.debut)}{f.fin ? ` au ${dateLongueAnnee(f.fin)}` : ''}
          {f.objectif ? ` · Objectif : ${f.objectif}` : ''}
        </p>
      ))}
      <div className="garder-ensemble mt-3 grid grid-cols-[8rem_1fr] gap-4 rounded-lg bg-slate-50 p-3">
        <div>
          <div className="text-2xl font-bold text-encre tabular-nums">{g.total}</div>
          <div className="text-xs text-slate-600">cours renseignés, dont {g.ras} RAS{g.absences > 0 && `, et ${g.absences} absence${g.absences > 1 ? 's' : ''}`}</div>
        </div>
        <div className="space-y-2">
          <BarreRepartition r={g.travail} libelle="Travail" />
          <BarreRepartition r={g.comportement} libelle="Comportement" />
        </div>
      </div>
      {l.length > 0 && (
        <div className="mt-4 space-y-3">
          <Legende />
          <EvolutionHebdo semaines={semaines} champ="travail" titre="Travail, semaine par semaine" max={max} />
          <EvolutionHebdo semaines={semaines} champ="comportement" titre="Comportement, semaine par semaine" max={max} />
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-4">
        <Tableau titre="Par mois" lignes={parMois.map((x) => ({ ...x, cle: new Date(`${x.cle}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) }))} />
        <Tableau titre="Par matière" lignes={parMatiere} />
      </div>
      {g.etiquettes.length > 0 && (
        <div className="garder-ensemble mt-4">
          <h3 className="mb-1 font-semibold">Observations les plus fréquentes</h3>
          <p className="text-sm">
            {g.etiquettes.filter(([e]) => estNegative(e)).map(([e, n]) => `${e} (${n})`).join(' · ') || '—'}
          </p>
          <p className="text-sm text-emerald-800">
            {g.etiquettes.filter(([e]) => !estNegative(e)).map(([e, n]) => `${e} (${n})`).join(' · ')}
          </p>
        </div>
      )}
      {remarques.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 font-semibold">Remarques des professeurs</h3>
          <ul className="space-y-0.5 text-sm">
            {remarques.map((s) => (
              <li key={s.id}>
                <span className="text-slate-500">{dateCourte(s.date)} · {capital(s.matiere)} :</span> {s.remarque}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Page>
  )
}

function Tableau({ titre, lignes }: { titre: string; lignes: ReturnType<typeof grouperPar> }) {
  return (
    <div className="garder-ensemble">
      <h3 className="mb-1 font-semibold">{titre}</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            <th />
            <th className="text-right font-normal">cours</th>
            <th className="font-normal">Travail</th>
            <th className="font-normal">Comport.</th>
          </tr>
        </thead>
        <tbody>
          {lignes.filter((x) => x.total).map((x) => (
            <tr key={x.cle} className="border-t border-slate-100">
              <td className="py-0.5 pr-2 first-letter:uppercase">{x.cle}</td>
              <td className="py-0.5 pr-2 text-right tabular-nums">{x.total}</td>
              <td className="w-1/3 py-0.5 pr-1"><BarreRepartition r={x.travail} compacte /></td>
              <td className="w-1/3 py-0.5"><BarreRepartition r={x.comportement} compacte /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
