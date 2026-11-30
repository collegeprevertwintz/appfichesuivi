import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Alerte, Bouton, Carte, Champ, message } from '../../composants/ui'
import { semaineAB, type ReglagesEdt } from '../../shared/edt'
import type { Referentiel } from '../../shared/types'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })

/** Semaines A/B, vacances et fériés : servent à retrouver le cours en cours quand un professeur se connecte. */
export function Calendrier({ referentiel, enregistrer }: { referentiel: Referentiel; enregistrer: (r: Referentiel) => Promise<void> }) {
  const [r, setR] = useState<ReglagesEdt>(referentiel.reglages)
  const [occupe, setOccupe] = useState(false)
  const [retour, setRetour] = useState<{ type: 'succes' | 'erreur'; texte: string } | null>(null)
  const maj = (p: Partial<ReglagesEdt>) => {
    setR({ ...r, ...p })
    setRetour(null)
  }

  async function valider() {
    const pb =
      (!ISO.test(r.lundiReferenceA) && 'Indiquez le lundi d\'une semaine A.') ||
      (!ISO.test(r.finS1) && 'Indiquez la fin du semestre 1.') ||
      (r.vacances.some((v) => !ISO.test(v.debut) || !ISO.test(v.fin) || v.fin < v.debut) && 'Une période de vacances a des dates incomplètes ou inversées.') ||
      (r.feries.some((f) => !ISO.test(f.date)) && 'Un jour férié n\'a pas de date.')
    if (pb) return setRetour({ type: 'erreur', texte: pb })
    setOccupe(true)
    try {
      const propre: ReglagesEdt = {
        ...r,
        vacances: [...r.vacances].sort((a, b) => a.debut.localeCompare(b.debut)),
        feries: [...r.feries].sort((a, b) => a.date.localeCompare(b.date))
      }
      await enregistrer({ ...referentiel, reglages: propre })
      setR(propre)
      setRetour({ type: 'succes', texte: 'Calendrier enregistré.' })
    } catch (e) {
      setRetour({ type: 'erreur', texte: message(e) })
    } finally {
      setOccupe(false)
    }
  }

  const sem = ISO.test(r.lundiReferenceA) ? semaineAB(aujourdhui(), r) : null

  return (
    <div className="space-y-5">
      <Carte titre="Semaines et semestres">
        <div className="grid gap-3 sm:grid-cols-3">
          <Champ libelle="Lundi d'une semaine A" type="date" value={r.lundiReferenceA} onChange={(e) => maj({ lundiReferenceA: e.target.value })} aide={sem ? `Cette semaine est une semaine ${sem}.` : undefined} />
          <Champ libelle="Dernier jour du semestre 1" type="date" value={r.finS1} onChange={(e) => maj({ finS1: e.target.value })} />
          <Champ libelle="Durée d'une heure de cours (min)" type="number" min={30} max={120} value={r.dureeCreneau} onChange={(e) => maj({ dureeCreneau: Number(e.target.value) || 55 })} />
        </div>
      </Carte>

      <Carte titre="Vacances" actions={<Bouton variante="secondaire" onClick={() => maj({ vacances: [...r.vacances, { libelle: '', debut: '', fin: '' }] })}><Plus className="size-4" /> Ajouter</Bouton>}>
        <p className="mb-3 text-xs text-slate-500">Du premier au dernier jour sans cours. Préréglé pour la zone B (académie de Strasbourg), 2026-2027.</p>
        <div className="space-y-2">
          {r.vacances.map((v, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
              <Champ libelle="Libellé" value={v.libelle} onChange={(e) => maj({ vacances: r.vacances.map((x, j) => (j === i ? { ...x, libelle: e.target.value } : x)) })} className="col-span-2 sm:col-span-1" />
              <Champ libelle="Du" type="date" value={v.debut} onChange={(e) => maj({ vacances: r.vacances.map((x, j) => (j === i ? { ...x, debut: e.target.value } : x)) })} />
              <Champ libelle="Au" type="date" value={v.fin} onChange={(e) => maj({ vacances: r.vacances.map((x, j) => (j === i ? { ...x, fin: e.target.value } : x)) })} />
              <Bouton variante="danger" aria-label="Supprimer" className="col-start-2 row-start-2 self-end sm:col-start-auto sm:row-start-auto" onClick={() => maj({ vacances: r.vacances.filter((_, j) => j !== i) })}>
                <Trash2 className="size-4" />
              </Bouton>
            </div>
          ))}
        </div>
      </Carte>

      <Carte titre="Jours fériés" actions={<Bouton variante="secondaire" onClick={() => maj({ feries: [...r.feries, { date: '', libelle: '' }] })}><Plus className="size-4" /> Ajouter</Bouton>}>
        <div className="space-y-2">
          {r.feries.map((f, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
              <Champ libelle="Libellé" value={f.libelle} onChange={(e) => maj({ feries: r.feries.map((x, j) => (j === i ? { ...x, libelle: e.target.value } : x)) })} className="col-span-2 sm:col-span-1" />
              <Champ libelle="Date" type="date" value={f.date} onChange={(e) => maj({ feries: r.feries.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)) })} />
              <Bouton variante="danger" aria-label="Supprimer" className="self-end" onClick={() => maj({ feries: r.feries.filter((_, j) => j !== i) })}>
                <Trash2 className="size-4" />
              </Bouton>
            </div>
          ))}
        </div>
      </Carte>

      {retour && <Alerte type={retour.type}>{retour.texte}</Alerte>}
      <Bouton occupe={occupe} onClick={() => void valider()}>Enregistrer le calendrier</Bouton>
    </div>
  )
}
