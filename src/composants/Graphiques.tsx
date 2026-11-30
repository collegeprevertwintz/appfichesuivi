import { useState } from 'react'
import { NIVEAUX } from '../shared/saisies'
import { dateCourte, type Repartition, type Semaine } from '../shared/synthese'
import { COULEUR, Visage } from './Niveau'
import { cx } from './ui'

export { COULEUR }

export function Legende({ className }: { className?: string }) {
  return (
    <div className={cx('flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600', className)}>
      {NIVEAUX.map((n) => (
        <span key={n.n} className="flex items-center gap-1.5">
          <Visage n={n.n} className="size-4" /> {n.libelle}
        </span>
      ))}
    </div>
  )
}

/** Barre 100 % empilée des trois niveaux, avec les effectifs en texte. */
export function BarreRepartition({ r, libelle, compacte }: { r: Repartition; libelle?: string; compacte?: boolean }) {
  const total = r[1] + r[2] + r[3]
  const detail = NIVEAUX.map((n) => `${n.libelle} ${r[n.n]}`).join(' · ')
  return (
    <div className="min-w-0">
      {libelle && <div className="mb-1 text-xs font-medium text-slate-600">{libelle}</div>}
      <div className="flex items-center gap-2">
        <div className={cx('flex flex-1 gap-0.5 overflow-hidden', compacte ? 'h-2.5 min-w-16' : 'h-3.5 min-w-24')} role="img" aria-label={`${libelle ?? ''} ${detail}`} title={detail}>
          {total === 0 ? (
            <div className="flex-1 rounded bg-slate-100" />
          ) : (
            NIVEAUX.filter((n) => r[n.n] > 0).map((n) => <div key={n.n} className="rounded" style={{ flexGrow: r[n.n], background: COULEUR[n.n] }} />)
          )}
        </div>
        {!compacte && <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-slate-600">{total ? detail : '—'}</span>}
      </div>
    </div>
  )
}

/**
 * Évolution semaine par semaine d'un champ : barres empilées (nombre de saisies par niveau).
 * Même échelle pour Travail et Comportement (passer `max`).
 */
export function EvolutionHebdo({ semaines, champ, titre, max }: { semaines: Semaine[]; champ: 'travail' | 'comportement'; titre: string; max: number }) {
  const [survol, setSurvol] = useState<number | null>(null)
  const H = 90
  const largeur = Math.max(semaines.length, 1)
  const pas = 100 / largeur
  const echelle = Math.max(max, 1)
  const s = survol !== null ? semaines[survol] : null
  const etiquetteTous = Math.ceil(semaines.length / 8)
  return (
    <figure className="garder-ensemble">
      <figcaption className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-slate-700">{titre}</span>
        <span className="h-4 text-xs text-slate-600 tabular-nums">
          {s ? `Semaine du ${dateCourte(s.lundi)} : ${s.total ? NIVEAUX.map((n) => `${n.libelle} ${s[champ][n.n]}`).join(' · ') : 'aucune saisie'}` : ''}
        </span>
      </figcaption>
      <div className="relative" onMouseLeave={() => setSurvol(null)}>
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="block h-24 w-full" role="img" aria-label={`${titre} par semaine`}>
          <line x1="0" x2="100" y1={H - 0.5} y2={H - 0.5} stroke="#cbd5e1" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {semaines.map((w, i) => {
            let y = H
            const lw = Math.min(pas * 0.7, 5)
            const x = i * pas + (pas - lw) / 2
            return (
              <g key={w.lundi} opacity={survol === null || survol === i ? 1 : 0.6}>
                {NIVEAUX.map((n) => {
                  const h = (w[champ][n.n] / echelle) * (H - 4)
                  if (!h) return null
                  y -= h
                  // 1 px de séparation entre segments
                  return <rect key={n.n} x={x} y={y + 0.6} width={lw} height={Math.max(h - 0.6, 0.6)} fill={COULEUR[n.n]} rx="0.6" />
                })}
              </g>
            )
          })}
        </svg>
        {/* zones de survol plus larges que les barres */}
        <div className="absolute inset-0 flex">
          {semaines.map((w, i) => (
            <div key={w.lundi} className="h-full flex-1" onMouseEnter={() => setSurvol(i)} onClick={() => setSurvol(i)} />
          ))}
        </div>
      </div>
      <div className="mt-1 flex text-[10px] text-slate-500">
        {semaines.map((w, i) => (
          <div key={w.lundi} className="flex-1 text-center">
            {i % etiquetteTous === 0 ? dateCourte(w.lundi) : ''}
          </div>
        ))}
      </div>
    </figure>
  )
}
