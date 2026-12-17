/**
 * Étiquettes proposées aux professeurs, réglables par la direction (bloc chiffré « etiquettes »).
 * Chaque étiquette est rattachée à un champ (travail ou comportement) et à un niveau (vert, orange, rouge).
 * Une étiquette retirée n'est plus proposée mais reste connue : les saisies passées gardent leur classement.
 */
import { ANCIENNES_NEGATIVES, ETIQUETTES, type Champ, type Niveau } from './saisies'

export interface Etiquette {
  libelle: string
  niveau: Niveau
  retiree?: boolean
}

export type ParametresEtiquettes = Record<Champ, Etiquette[]>

export const CHAMPS_ETIQUETTES: Champ[] = ['travail', 'comportement']
export const LONGUEUR_MAX_ETIQUETTE = 40
/** Au-delà, la carte élève devient longue sur téléphone. */
export const MAX_PAR_NIVEAU = 10

/** La liste d'origine. */
export function etiquettesParDefaut(): ParametresEtiquettes {
  const de = (c: Champ): Etiquette[] => [
    ...ETIQUETTES[c].positives.map((libelle) => ({ libelle, niveau: 1 as Niveau })),
    ...ETIQUETTES[c].moyennes.map((libelle) => ({ libelle, niveau: 2 as Niveau })),
    ...ETIQUETTES[c].difficiles.map((libelle) => ({ libelle, niveau: 3 as Niveau }))
  ]
  return { travail: de('travail'), comportement: de('comportement') }
}

/** Nettoie un libellé saisi : espaces superflus, longueur maximale. */
export const nettoyer = (x: string) => x.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_MAX_ETIQUETTE)
const meme = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0

/** Contrôle défensif d'un bloc relu (données d'une ancienne version ou abîmées). */
export function lireParametres(x: unknown): ParametresEtiquettes {
  const d = etiquettesParDefaut()
  if (!x || typeof x !== 'object') return d
  const out = {} as ParametresEtiquettes
  for (const c of CHAMPS_ETIQUETTES) {
    const l = (x as Record<string, unknown>)[c]
    out[c] = Array.isArray(l)
      ? l
          .filter((e): e is Etiquette => !!e && typeof e.libelle === 'string' && [1, 2, 3].includes(e.niveau))
          .map((e) => ({ libelle: nettoyer(e.libelle), niveau: e.niveau, ...(e.retiree ? { retiree: true } : {}) }))
          .filter((e) => e.libelle)
      : d[c]
  }
  return out
}

/** Étiquettes proposées au professeur pour un champ et un niveau. */
export const proposees = (p: ParametresEtiquettes, c: Champ, n: Niveau): string[] => p[c].filter((e) => e.niveau === n && !e.retiree).map((e) => e.libelle)

/** Ajoute une étiquette (ou remet une étiquette retirée, au niveau demandé). Renvoie une erreur lisible si impossible. */
export function ajouter(p: ParametresEtiquettes, c: Champ, n: Niveau, libelle: string): ParametresEtiquettes | string {
  const l = nettoyer(libelle)
  if (!l) return 'Écrivez le libellé de l’étiquette.'
  const existante = p[c].find((e) => meme(e.libelle, l))
  if (existante && !existante.retiree) return `« ${existante.libelle} » existe déjà dans ce champ.`
  if (proposees(p, c, n).length >= MAX_PAR_NIVEAU) return `${MAX_PAR_NIVEAU} étiquettes au plus par niveau, pour que la carte reste lisible sur téléphone.`
  const reste = p[c].filter((e) => e !== existante)
  return { ...p, [c]: [...reste, { libelle: existante?.libelle ?? l, niveau: n }] }
}

/** Retire une étiquette (elle reste connue pour les saisies passées). */
export const retirer = (p: ParametresEtiquettes, c: Champ, libelle: string): ParametresEtiquettes => ({
  ...p,
  [c]: p[c].map((e) => (e.libelle === libelle ? { ...e, retiree: true } : e))
})

/** Revient à la liste d'origine, en gardant connues (retirées) les étiquettes ajoutées entre-temps. */
export function reinitialiser(p: ParametresEtiquettes): ParametresEtiquettes {
  const d = etiquettesParDefaut()
  const out = {} as ParametresEtiquettes
  for (const c of CHAMPS_ETIQUETTES) {
    const ajoutees = p[c].filter((e) => !d[c].some((x) => meme(x.libelle, e.libelle))).map((e) => ({ ...e, retiree: true }))
    out[c] = [...d[c], ...ajoutees]
  }
  return out
}

/**
 * Classement d'une étiquette dans les synthèses : « à surveiller » (orange ou rouge) ou positive (vert).
 * Les étiquettes inconnues (anciennes versions) sont classées d'après les listes d'origine.
 */
export function classeur(p: ParametresEtiquettes): (e: string) => boolean {
  const niveaux = new Map<string, Niveau>()
  for (const c of CHAMPS_ETIQUETTES) for (const e of p[c]) niveaux.set(e.libelle, Math.max(niveaux.get(e.libelle) ?? 1, e.niveau) as Niveau)
  const d = etiquettesParDefaut()
  const negativesOrigine = new Set<string>([...ANCIENNES_NEGATIVES, ...CHAMPS_ETIQUETTES.flatMap((c) => d[c].filter((e) => e.niveau > 1).map((e) => e.libelle))])
  return (e) => {
    const n = niveaux.get(e)
    return n ? n > 1 : negativesOrigine.has(e)
  }
}
