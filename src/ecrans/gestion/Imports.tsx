import { CheckCircle2, FileSpreadsheet, FileUp, Lock } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Alerte, Bouton, Carte, message } from '../../composants/ui'
import { ErreurImport } from '../../imports/erreurs'
import { appliquerEdt, appliquerEleves, appliquerNomenclature, controles, resume } from '../../imports/referentiel'
import { lireSiecle, type SiecleLu } from '../../imports/siecle'
import type { InfoImport, Referentiel } from '../../shared/types'

const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '')

/** Applique un lot de fichiers au référentiel : nomenclature, puis élèves, puis emploi du temps. */
async function appliquerFichiers(depart: Referentiel, fichiers: File[]): Promise<{ ref: Referentiel; lus: string[]; alertes: string[] }> {
  let ref = depart
  const siecle: { nom: string; lu: SiecleLu }[] = []
  const edt: File[] = []
  const alertes: string[] = []
  for (const f of fichiers) {
    if (/\.xlsx$/i.test(f.name)) edt.push(f)
    else if (/\.(xml|zip)$/i.test(f.name)) siecle.push({ nom: f.name, lu: lireSiecle(f.name, new Uint8Array(await f.arrayBuffer())) })
    else throw new ErreurImport(`« ${f.name} » : format non pris en charge (attendus : .xml ou .zip SIECLE, .xlsx emploi du temps MBN).`)
  }
  siecle.sort((a, b) => (a.lu.type === 'siecle_nomenclature' ? -1 : 0) - (b.lu.type === 'siecle_nomenclature' ? -1 : 0))
  for (const { nom, lu } of siecle) {
    if (ref.uai && lu.entete.uai && ref.uai !== lu.entete.uai) alertes.push(`« ${nom} » vient d'un autre établissement (${lu.entete.uai}, attendu ${ref.uai}).`)
    ref = lu.type === 'siecle_nomenclature' ? appliquerNomenclature(ref, lu.nomenclature, nom, lu.entete.dateExport) : appliquerEleves(ref, lu, nom)
  }
  if (edt.length > 1) throw new ErreurImport("Un seul export d'emploi du temps à la fois.")
  for (const f of edt) ref = appliquerEdt(ref, new Uint8Array(await f.arrayBuffer()), f.name)
  return { ref, lus: fichiers.map((f) => f.name), alertes }
}

export function Imports({ referentiel, enregistrer }: { referentiel: Referentiel; enregistrer: (r: Referentiel) => Promise<void> }) {
  const [apercu, setApercu] = useState<{ ref: Referentiel; lus: string[]; alertes: string[] } | null>(null)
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
      setApercu(await appliquerFichiers(apercu?.ref ?? referentiel, [...liste]))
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
  const incoherences = controles(affiche)

  return (
    <div className="space-y-5">
      <Carte titre="Fichiers à importer">
        <p className="mb-3 text-sm text-slate-600">
          Déposez les exports de l'année : <b>ElevesSansAdresses.xml</b> et <b>Nomenclature.xml</b> (SIECLE, .xml ou .zip) et l'export des
          <b> cours</b> de l'emploi du temps MBN (.xlsx). Ils sont lus dans ce navigateur : seules les données utiles sont chiffrées puis envoyées.
        </p>
        <div
          onDragOver={(e) => { e.preventDefault(); setSurvol(true) }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => { e.preventDefault(); setSurvol(false); void choisir(e.dataTransfer.files) }}
          className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center ${survol ? 'border-encre bg-blue-50' : 'border-slate-300'}`}
        >
          <FileUp className="size-8 text-slate-400" />
          <span className="text-sm text-slate-600">Glissez les fichiers ici, ou</span>
          <Bouton variante="secondaire" onClick={() => entree.current?.click()}>Choisir les fichiers</Bouton>
          <input ref={entree} type="file" multiple accept=".xml,.zip,.xlsx" className="hidden" onChange={(e) => void choisir(e.target.files)} />
        </div>
        {erreur && <div className="mt-3"><Alerte type="erreur">{erreur}</Alerte></div>}
        {succes && <div className="mt-3"><Alerte type="succes">{succes}</Alerte></div>}
      </Carte>

      {apercu && (
        <Carte titre="Vérifiez avant d'enregistrer" className="border-encre/40 ring-2 ring-encre/10">
          <p className="mb-3 text-sm text-slate-600">Fichiers lus : {apercu.lus.join(', ')}.</p>
          {apercu.alertes.map((a) => <div key={a} className="mb-2"><Alerte type="attention">{a}</Alerte></div>)}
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
        <ul className="mt-4 space-y-2 text-sm">
          <LigneImport libelle="Élèves (SIECLE)" info={affiche.imports.eleves} />
          <LigneImport libelle="Nomenclature (SIECLE)" info={affiche.imports.nomenclature} />
          <LigneImport libelle="Emploi du temps (MBN)" info={affiche.imports.edt} />
        </ul>
        {incoherences.map((a) => <div key={a} className="mt-3"><Alerte type="attention">{a}</Alerte></div>)}
      </Carte>

      {affiche.classes.length > 0 && <TableClasses referentiel={affiche} />}
    </div>
  )
}

function LigneImport({ libelle, info }: { libelle: string; info?: InfoImport }) {
  return (
    <li className="flex items-start gap-2">
      {info ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" /> : <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-slate-300" />}
      <div>
        <span className="font-medium">{libelle}</span>{' '}
        {info ? (
          <span className="text-slate-500">
            — {info.fichier}, importé le {date(info.le)}
            {info.dateExport ? ` (export du ${date(info.dateExport)})` : ''}
          </span>
        ) : (
          <span className="text-slate-400">— pas encore importé</span>
        )}
        {info?.avertissements?.map((a) => <div key={a} className="text-xs text-amber-700">{a}</div>)}
      </div>
    </li>
  )
}

function TableClasses({ referentiel }: { referentiel: Referentiel }) {
  const lignes = useMemo(
    () =>
      referentiel.classes.map((c) => ({
        classe: c,
        eleves: referentiel.eleves.filter((e) => e.classe === c).length,
        profs: referentiel.profs.filter((p) => p.classes.includes(c)).length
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
              <th className="py-2 font-medium">Professeurs (EDT)</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.classe} className="border-b border-slate-100">
                <td className="py-1.5 pr-4 font-medium">{l.classe}</td>
                <td className={`py-1.5 pr-4 ${l.eleves ? '' : 'text-amber-600'}`}>{l.eleves || '—'}</td>
                <td className={`py-1.5 ${l.profs ? '' : 'text-amber-600'}`}>{l.profs || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Carte>
  )
}
