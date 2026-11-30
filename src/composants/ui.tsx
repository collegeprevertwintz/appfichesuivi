import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type Variante = 'principal' | 'secondaire' | 'danger' | 'discret'

export function Bouton({
  variante = 'principal',
  occupe,
  className,
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; occupe?: boolean }) {
  const styles: Record<Variante, string> = {
    principal: 'bg-encre text-white hover:bg-encre-clair disabled:bg-slate-400',
    secondaire: 'bg-white text-encre border border-slate-300 hover:bg-slate-100 disabled:text-slate-400',
    danger: 'bg-white text-red-700 border border-red-300 hover:bg-red-50 disabled:opacity-50 disabled:hover:bg-white',
    discret: 'text-encre hover:underline px-1'
  }
  return (
    <button
      {...p}
      disabled={p.disabled || occupe}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors',
        variante !== 'discret' && 'min-h-11 px-4 py-2',
        styles[variante],
        className
      )}
    >
      {occupe && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export function Champ({ libelle, aide, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { libelle: string; aide?: ReactNode }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-sm font-medium text-slate-700">{libelle}</span>
      <input {...p} className="block w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-encre focus:outline-none focus:ring-2 focus:ring-encre/20" />
      {aide && <span className="mt-1 block text-xs text-slate-500">{aide}</span>}
    </label>
  )
}

export function ChampMotDePasse({ libelle, aide, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { libelle: string; aide?: ReactNode }) {
  const [voir, setVoir] = useState(false)
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-sm font-medium text-slate-700">{libelle}</span>
      <span className="relative block">
        <input
          {...p}
          type={voir ? 'text' : 'password'}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="block w-full min-h-11 rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-11 text-base focus:border-encre focus:outline-none focus:ring-2 focus:ring-encre/20"
        />
        <button
          type="button"
          onClick={() => setVoir(!voir)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-500"
          aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        >
          {voir ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      </span>
      {aide && <span className="mt-1 block text-xs text-slate-500">{aide}</span>}
    </label>
  )
}

export function Carte({ titre, children, className, actions }: { titre?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={cx('rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5', className)}>
      {(titre || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {titre && <h2 className="text-lg font-semibold text-encre">{titre}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function Alerte({ type = 'info', children }: { type?: 'info' | 'erreur' | 'succes' | 'attention'; children: ReactNode }) {
  const s = {
    info: 'bg-blue-50 border-blue-200 text-blue-900',
    erreur: 'bg-red-50 border-red-200 text-red-800',
    succes: 'bg-green-50 border-green-200 text-green-800',
    attention: 'bg-amber-50 border-amber-200 text-amber-900'
  }[type]
  return (
    <div role={type === 'erreur' ? 'alert' : undefined} className={cx('rounded-lg border px-3 py-2 text-sm', s)}>
      {children}
    </div>
  )
}

/** Message d'erreur lisible à partir de n'importe quelle exception. */
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

export { cx }
