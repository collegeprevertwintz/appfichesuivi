/** Lecture d'un classeur Excel (.xlsx) dans le navigateur : première feuille, cellules brutes. Repris de PerdirNote. */
import { unzipSync, strFromU8 } from 'fflate'
import { ErreurImport } from './erreurs'

export type Cellule = string | number | null

function colonneDe(ref: string): number {
  let n = 0
  for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}
const dechapper = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')

export function lireXlsx(octets: Uint8Array): Cellule[][] {
  const f = lireXlsxFeuilles(octets, true)
  return f[0].lignes
}

/**
 * Toutes les feuilles d'un classeur .xlsx, dans l'ordre du classeur, avec leur nom. Les tableaux croisés dynamiques
 * (xl/pivot…) sont ignorés : seules les cellules des feuilles sont lues. `premiereSeule` : la première feuille seulement.
 */
export function lireXlsxFeuilles(octets: Uint8Array, premiereSeule = false): { nom: string; lignes: Cellule[][] }[] {
  const z = unzipSync(octets, { filter: (fi) => !/^xl\/pivot(Tables|Cache)\//.test(fi.name) })
  const txt = (n: string) => (z[n] ? strFromU8(z[n]) : '')
  const partages: string[] = []
  for (const m of txt('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)) partages.push(dechapper([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('')))
  const fichiers = Object.keys(z).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
  if (!fichiers.length) throw new ErreurImport('Ce classeur ne contient aucune feuille lisible.')
  // ordre et noms du classeur (workbook.xml → relations), sinon ordre des fichiers
  const rels = [...txt('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0])
  const feuilles: { nom: string; chemin: string }[] = []
  for (const m of txt('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    const nom = dechapper(m[0].match(/name="([^"]*)"/)?.[1] ?? '')
    const rid = m[0].match(/r:id="([^"]+)"/)?.[1]
    const cible = rid ? rels.find((r) => r.includes(`Id="${rid}"`))?.match(/Target="([^"]+)"/)?.[1] : undefined
    const chemin = cible ? (cible.startsWith('/') ? cible.slice(1) : `xl/${cible.replace(/^\.\//, '')}`) : null
    if (chemin && z[chemin]) feuilles.push({ nom, chemin })
  }
  if (!feuilles.length) feuilles.push(...fichiers.map((f, i) => ({ nom: `Feuille ${i + 1}`, chemin: f })))
  const lire = (chemin: string): Cellule[][] => {
    const lignes: Cellule[][] = []
    for (const r of txt(chemin).matchAll(/<row[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const ligne: Cellule[] = []
      for (const c of (r[1] ?? '').matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1]
        const ref = attrs.match(/r="([A-Z]+\d+)"/)?.[1]
        const type = attrs.match(/t="(\w+)"/)?.[1]
        const v = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1]
        const inline = c[2]?.match(/<is>([\s\S]*?)<\/is>/)?.[1]
        let val: Cellule = null
        if (type === 's' && v !== undefined) val = partages[Number(v)] ?? null
        else if (type === 'inlineStr' && inline) val = dechapper([...inline.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''))
        else if (type === 'str' && v !== undefined) val = dechapper(v)
        else if (v !== undefined && v !== '') val = Number(v)
        if (ref) ligne[colonneDe(ref)] = val
      }
      lignes.push(Array.from(ligne, (x) => x ?? null))
    }
    return lignes
  }
  return (premiereSeule ? feuilles.slice(0, 1) : feuilles).map((f) => ({ nom: f.nom, lignes: lire(f.chemin) }))
}

