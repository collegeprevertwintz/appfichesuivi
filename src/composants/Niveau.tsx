import { Frown, Meh, Smile } from 'lucide-react'
import { niveau, type Niveau } from '../shared/saisies'
import { cx } from './ui'

/** Couleurs des trois niveaux (vert, orange, rouge ; contrôlées pour le daltonisme, toujours avec un visage ou un libellé). */
export const COULEUR: Record<Niveau, string> = { 1: '#059669', 2: '#f59e0b', 3: '#dc2626' }
export const ICONE = { 1: Smile, 2: Meh, 3: Frown } as const

/** Visage blanc sur pastille de couleur. */
export function Visage({ n, className }: { n: Niveau; className?: string }) {
  const I = ICONE[n]
  return (
    <span className={cx('inline-flex shrink-0 items-center justify-center rounded-full text-white', className ?? 'size-5')} style={{ background: COULEUR[n] }} aria-label={niveau(n).libelle} role="img">
      <I className="size-[75%]" strokeWidth={2.4} />
    </span>
  )
}

/** Étiquette colorée « Travail : Moyen » bien visible d'un coup d'œil. */
export function Pastille({ n, champ }: { n: Niveau; champ?: string }) {
  const I = ICONE[n]
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full py-0.5 pl-1 pr-2 text-xs font-semibold text-white" style={{ background: COULEUR[n] }}>
      <I className="size-4" strokeWidth={2.4} />
      {champ ? `${champ} : ` : ''}
      {niveau(n).libelle}
    </span>
  )
}
