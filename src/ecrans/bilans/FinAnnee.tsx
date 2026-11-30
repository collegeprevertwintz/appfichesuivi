import { Archive, Printer, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alerte, Bouton, Carte, Champ, message } from '../../composants/ui'
import { compterDonnees, purger, saisiesDeLaPeriode } from '../../lib/saisies'
import type { Fiches } from '../../shared/fiches'
import type { Saisie } from '../../shared/saisies'
import { dateCourte } from '../../shared/synthese'
import type { Referentiel } from '../../shared/types'
import { BilanAnnuel, Impression } from './Bilans'

/** Fin d'année : bilans annuels à archiver (PDF), puis effacement de toutes les fiches et saisies. */
export function FinAnnee({ cle, referentiel: ref, fiches, etablissement, recharger }: { cle: CryptoKey; referentiel: Referentiel; fiches: Fiches; etablissement: string | null; recharger: () => Promise<void> }) {
  const [compte, setCompte] = useState<{ saisies: number; debut: string | null; fin: string | null } | null>(null)
  const [saisies, setSaisies] = useState<Saisie[] | null>(null)
  const [impression, setImpression] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [archive, setArchive] = useState(false)
  const [mot, setMot] = useState('')
  const [fait, setFait] = useState<string | null>(null)

  useEffect(() => {
    compterDonnees().then(setCompte, (e) => setErreur(message(e)))
  }, [fait])

  const eleves = new Map(ref.eleves.map((e) => [e.id, e]))
  const ids = [...new Set([...fiches.fiches.map((f) => f.eleveId), ...(saisies ?? []).map((s) => s.eleveId)])]
  const suivis = ids
    .map((id) => eleves.get(id))
    .filter((e) => !!e)
    .sort((a, b) => (a!.classe ?? '').localeCompare(b!.classe ?? '', 'fr', { numeric: true }) || a!.nom.localeCompare(b!.nom, 'fr'))
  const absents = ids.filter((id) => !eleves.has(id)).length

  async function preparer() {
    setOccupe(true)
    setErreur(null)
    try {
      setSaisies(await saisiesDeLaPeriode(cle, '2000-01-01', '2999-12-31'))
      setImpression(true)
    } catch (e) {
      setErreur(message(e))
    } finally {
      setOccupe(false)
    }
  }

  async function effacer() {
    setOccupe(true)
    setErreur(null)
    try {
      const r = await purger()
      setFait(`${r.saisies} saisie${r.saisies > 1 ? 's' : ''} et ${fiches.fiches.length} fiche${fiches.fiches.length > 1 ? 's' : ''} effacées. L'emploi du temps et les mots de passe sont conservés.`)
      setArchive(false)
      setMot('')
      setSaisies(null)
      await recharger()
    } catch (e) {
      setErreur(message(e))
    } finally {
      setOccupe(false)
    }
  }

  if (impression && saisies)
    return (
      <Impression titre={`${suivis.length} bilan${suivis.length > 1 ? 's' : ''} annuel${suivis.length > 1 ? 's' : ''}`} onFermer={() => setImpression(false)}>
        {suivis.map((e) => (
          <BilanAnnuel
            key={e!.id}
            etablissement={etablissement}
            eleve={e!}
            fiches={fiches.fiches.filter((f) => f.eleveId === e!.id)}
            saisies={saisies}
            debut={compte?.debut ?? ref.calendrier?.debutAnnee ?? ''}
            fin={compte?.fin ?? ref.calendrier?.finAnnee ?? ''}
          />
        ))}
      </Impression>
    )

  return (
    <div className="space-y-5">
      {fait && <Alerte type="succes">{fait}</Alerte>}
      {erreur && <Alerte type="erreur">{erreur}</Alerte>}

      <Carte titre={<span className="flex items-center gap-2"><Archive className="size-5" /> 1. Archiver les bilans annuels</span>}>
        <p className="text-sm text-slate-600">
          Un bilan par élève suivi : progression semaine par semaine, répartition par mois et par matière, observations et remarques des professeurs.
          Imprimez-les ou enregistrez-les en PDF avant d'effacer les données.
        </p>
        {compte && (
          <p className="mt-2 text-sm">
            {fiches.fiches.length} fiche{fiches.fiches.length > 1 ? 's' : ''} · {compte.saisies} saisie{compte.saisies > 1 ? 's' : ''}
            {compte.debut && compte.fin ? ` du ${dateCourte(compte.debut)} au ${dateCourte(compte.fin)}` : ''}
          </p>
        )}
        {absents > 0 && saisies && <p className="mt-1 text-xs text-amber-700">{absents} élève(s) ne figurent plus dans l'emploi du temps : leurs bilans ne peuvent pas être nommés.</p>}
        <Bouton className="mt-3" occupe={occupe && !impression} disabled={!fiches.fiches.length && !compte?.saisies} onClick={() => void preparer()}>
          <Printer className="size-4" /> Préparer les bilans annuels
        </Bouton>
      </Carte>

      <Carte titre={<span className="flex items-center gap-2"><Trash2 className="size-5" /> 2. Effacer les données de l'année</span>}>
        <p className="text-sm text-slate-600">
          Efface définitivement toutes les fiches et toutes les saisies des professeurs. L'emploi du temps, le nom de l'établissement et les mots de passe sont conservés.
          Cette opération ne peut pas être annulée.
        </p>
        <label className="mt-3 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4" checked={archive} onChange={(e) => setArchive(e.target.checked)} />
          J'ai imprimé ou enregistré les bilans annuels.
        </label>
        <Champ className="mt-3 max-w-xs" libelle="Tapez PURGER pour confirmer" value={mot} onChange={(e) => setMot(e.target.value)} autoComplete="off" />
        <Bouton variante="danger" className="mt-3" occupe={occupe} disabled={!archive || mot.trim().toUpperCase() !== 'PURGER'} onClick={() => void effacer()}>
          <Trash2 className="size-4" /> Effacer définitivement
        </Bouton>
      </Carte>
    </div>
  )
}
