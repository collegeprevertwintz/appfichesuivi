import { Printer } from 'lucide-react'
import { Bouton } from './ui'

/** Affichage imprimable de la clé de secours. */
export function CleSecours({ cle, etablissement }: { cle: string; etablissement: string | null }) {
  return (
    <div>
      <div className="rounded-xl border-2 border-dashed border-encre/40 bg-white p-4 text-center print:border-black">
        <div className="text-sm text-slate-600">Clé de secours — Fiches de suivi{etablissement ? ` — ${etablissement}` : ''}</div>
        <div className="mt-2 break-all font-mono text-lg font-semibold tracking-wider text-encre sm:text-xl">{cle}</div>
        <div className="mt-2 text-xs text-slate-500">
          Imprimée le {new Date().toLocaleDateString('fr-FR')}. À conserver au coffre : elle permet de redéfinir le mot de passe de la direction s'il est perdu.
          Sans elle et sans ce mot de passe, les données sont définitivement illisibles.
        </div>
      </div>
      <Bouton variante="secondaire" className="pas-imprimer mt-3" onClick={() => window.print()}>
        <Printer className="size-4" /> Imprimer
      </Bouton>
    </div>
  )
}
