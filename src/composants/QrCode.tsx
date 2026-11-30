import { useMemo } from 'react'
import { encode } from 'uqr'

/** QR code dessiné en SVG (net à l'impression, aucun service extérieur). */
export function QrCode({ texte, taille = 200, className }: { texte: string; taille?: number; className?: string }) {
  const { chemin, n } = useMemo(() => {
    const qr = encode(texte, { ecc: 'M', border: 2 })
    let d = ''
    qr.data.forEach((ligne, y) => ligne.forEach((noir, x) => noir && (d += `M${x} ${y}h1v1h-1z`)))
    return { chemin: d, n: qr.size }
  }, [texte])
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width={taille} height={taille} className={className} role="img" aria-label={`QR code : ${texte}`} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={chemin} fill="#000" />
    </svg>
  )
}
