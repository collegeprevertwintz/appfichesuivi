import { CalendarDays, CheckCircle2, FileUp, Lock } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Alerte, Bouton, Carte, message } from '../../composants/ui'
import { ErreurImport } from '../../imports/erreurs'
import { decoder, lireExportKosmos } from '../../imports/kosmos'
import { appliquerEdt, resume } from '../../imports/referentiel'
import type { Referentiel } from '../../shared/types'

const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '')

interface Apercu {
  ref: Referentiel
  alertes: string[]
}

async function lireFichier(depart: Referentiel, f: File): Promise<Apercu> {
  if (!/\.xml$/i.test(f.name)) throw new ErreurImport(`« ${f.name} » : un fichier .xml est attendu (export XML de l'emploi du temps MBN).`)
  const lu = lireExportKosmos(decoder(new Uint8Array(await f.arrayBuffer())))
  const alertes = depart.uai && lu.uai && depart.uai !== lu.uai ? [`Ce fichier vient d'un autre établissement (${lu.uai}, attendu ${depart.uai}).`] : []
  return { ref: appliquerEdt(depart, lu, f.name), alertes }
}

export function Imports({ referentiel, enregistrer }: { referentiel: Referentiel; enregistrer: (r: Referentiel) => Promise<void> }) {
  const [apercu, setApercu] = useState<Apercu | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [survol, setSurvol] = useState(false)
  const entree = useRef<HTMLInputElement>(null)
  const affiche = apercu?.ref ?? referentiel

  async function choisir(liste: FileList | null) {
    if (!liste?.length) return
    setErreur(null)
    setSucces(null)
    try {
      if (liste.length > 1) throw new ErreurImport("Un seul fichier à la fois : l'export XML de l'emploi du temps.")
      setApercu(await lireFichier(referentiel, liste[0]))
    } catch (e) {
      setErreur(e instanceof ErreurImport ? e.message : `Lecture impossible : ${message(e)}`)
    } finally {
      if (entree.current) entree.current.value = ''
    }
  }

  async function valider() {
    if (!apercu) return
    setOccupe(true)
    setErreur(null)
    try {
      await enregistrer(apercu.ref)
      setApercu(null)
      setSucces('Données chiffrées et enregistrées.')
    } catch (e) {
      setErreur(message(e))
    } finally {
      setOccupe(false)
    }
  }

  const r = resume(affiche)
  const info = affiche.import

  return (
    <div className="space-y-5">
      <Carte titre="Emploi du temps à importer">
        <p className="mb-3 text-sm text-slate-600">
          Déposez l'<b>export XML de l'emploi du temps MBN</b> (fichier « schedulesExport »). Il apporte les élèves, leurs groupes, les professeurs,
          les cours et le calendrier. Il est lu dans ce navigateur : seules les données utiles sont chiffrées puis envoyées.
          Réimportez-le de temps en temps : il contient aussi les annulations et les remplacements.
        </p>
        <div
          onDragOver={(e) => { e.preventDefault(); setSurvol(true) }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => { e.preventDefault(); setSurvol(false); void choisir(e.dataTransfer.files) }}
          className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center ${survol ? 'border-encre bg-blue-50' : 'border-slate-300'}`}
        >
          <FileUp className="size-8 text-slate-400" />
          <span className="text-sm text-slate-600">Glissez le fichier ici, ou</span>
          <Bouton variante="secondaire" onClick={() => entree.current?.click()}>Choisir le fichier</Bouton>
          <input ref={entree} type="file" accept=".xml" className="hidden" onChange={(e) => void choisir(e.target.files)} />
        </div>
        {erreur && <div className="mt-3"><Alerte type="erreur">{erreur}</Alerte></div>}
        {succes && <div className="mt-3"><Alerte type="succes">{succes}</Alerte></div>}
      </Carte>

      {apercu && (
        <Carte titre="Vérifiez avant d'enregistrer" className="border-encre/40 ring-2 ring-encre/10">
          {apercu.alertes.map((a) => <div key={a} className="mb-2"><Alerte type="attention">{a}</Alerte></div>)}
          <p className="mb-3 text-sm text-slate-600">Les chiffres ci-dessous sont ceux du fichier lu. Rien n'est encore enregistré.</p>
          <div className="flex flex-wrap gap-2">
            <Bouton occupe={occupe} onClick={() => void valider()}>
              <Lock className="size-4" /> Chiffrer et enregistrer
            </Bouton>
            <Bouton variante="secondaire" onClick={() => setApercu(null)} disabled={occupe}>Annuler</Bouton>
          </div>
        </Carte>
      )}

      <Carte titre={apercu ? 'Aperçu après import' : 'Données enregistrées'}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ['Élèves', r.eleves],
              ['Classes', r.classes],
              ['Professeurs', r.profs],
              ['Cours / semaine', r.cours]
            ] as const
          ).map(([l, n]) => (
            <div key={l} className="rounded-lg bg-slate-50 p-3">
              <div className="text-2xl font-semibold text-encre">{n}</div>
              <div className="text-xs text-slate-500">{l}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-start gap-2 text-sm">
          {info ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" /> : <FileUp className="mt-0.5 size-4 shrink-0 text-slate-300" />}
          <div>
            {info ? (
              <span className="text-slate-600">
                {info.fichier}, importé le {date(info.le)}
                {info.dateExport ? ` (export du ${date(info.dateExport)})` : ''}
              </span>
            ) : (
              <span className="text-slate-400">Aucun emploi du temps importé pour l'instant.</span>
            )}
            {info?.avertissements.map((a) => <div key={a} className="text-xs text-amber-700">{a}</div>)}
          </div>
        </div>
        {affiche.calendrier && (
          <p className="mt-3 flex items-start gap-2 text-sm text-slate-600">
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-slate-400" />
            <span>
              Calendrier : année du {date(affiche.calendrier.debutAnnee)} au {date(affiche.calendrier.finAnnee)},{' '}
              {affiche.calendrier.vacances.length} périodes de vacances, {affiche.calendrier.feries.length} jours fériés ou ponts,{' '}
              {affiche.seances.length} séances ponctuelles (remplacements, déplacements).
            </span>
          </p>
        )}
      </Carte>

      {affiche.classes.length > 0 && <TableClasses referentiel={affiche} />}
    </div>
  )
}

function TableClasses({ referentiel }: { referentiel: Referentiel }) {
  const lignes = useMemo(
    () =>
      referentiel.classes.map((c) => ({
        classe: c,
        eleves: referentiel.eleves.filter((e) => e.classe === c).length,
        profs: referentiel.profs.filter((p) => p.classes.includes(c)).length,
        groupes: new Set(referentiel.cours.filter((x) => x.classes.includes(c)).flatMap((x) => x.groupes)).size
      })),
    [referentiel]
  )
  return (
    <Carte titre="Classes">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-slate-500">
              <th className="py-2 pr-4 font-medium">Classe</th>
              <th className="py-2 pr-4 font-medium">Élèves</th>
              <th className="py-2 pr-4 font-medium">Professeurs</th>
              <th className="py-2 font-medium">Groupes</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.classe} className="border-b border-slate-100">
                <td className="py-1.5 pr-4 font-medium">{l.classe}</td>
                <td className={`py-1.5 pr-4 ${l.eleves ? '' : 'text-amber-600'}`}>{l.eleves || '—'}</td>
                <td className={`py-1.5 pr-4 ${l.profs ? '' : 'text-amber-600'}`}>{l.profs || '—'}</td>
                <td className="py-1.5 text-slate-500">{l.groupes || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Carte>
  )
}
