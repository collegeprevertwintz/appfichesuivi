import { ArrowLeft, Printer } from 'lucide-react'
import { Bouton } from '../../composants/ui'
import { QrCode } from '../../composants/QrCode'

/** Affiche A4 à mettre en salle : QR code vers l'écran de saisie des professeurs. */
export function Affiche({ lien, etablissement, onFermer }: { lien: string; etablissement: string | null; onFermer: () => void }) {
  return (
    <div>
      <div className="pas-imprimer mb-4 flex gap-2">
        <Bouton variante="secondaire" onClick={onFermer}><ArrowLeft className="size-4" /> Retour</Bouton>
        <Bouton onClick={() => window.print()}><Printer className="size-4" /> Imprimer</Bouton>
      </div>
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center print:border-0 print:p-0">
        <div className="text-sm uppercase tracking-wide text-slate-500">{etablissement}</div>
        <h1 className="mt-1 text-3xl font-bold text-encre">Fiches de suivi</h1>
        <p className="mt-1 text-lg text-slate-700">Saisie des professeurs</p>
        <QrCode texte={lien} taille={320} className="mx-auto my-6" />
        <ol className="mx-auto max-w-sm space-y-1 text-left text-base text-slate-700">
          <li>1. Scannez le code avec l'appareil photo du téléphone.</li>
          <li>2. La première fois : mot de passe des professeurs, puis votre nom.</li>
          <li>3. Le cours en cours s'affiche : quelques touches par élève suivi.</li>
        </ol>
        <p className="mt-6 break-all font-mono text-sm text-slate-500">{lien}</p>
      </div>
    </div>
  )
}
