/**
 * Lecture des exports SIECLE/BEE dans le navigateur : ElevesSansAdresses (ou ElevesAvecAdresses) et Nomenclature.
 * Repris de PerdirNote (lot 2), réduit à ce dont les fiches de suivi ont besoin. Rien ne quitte le navigateur ici.
 */
import { XMLParser } from 'fast-xml-parser'
import { unzipSync } from 'fflate'
import { ErreurImport } from './erreurs'

export type TypeSiecle = 'siecle_eleves' | 'siecle_nomenclature'

// ------------------------------------------------------------------ décodage

/** ISO-8859-15 = Latin-1 sauf 8 caractères (€, Š, š, Ž, ž, Œ, œ, Ÿ). */
const LATIN9: Record<number, string> = { 0xa4: '€', 0xa6: 'Š', 0xa8: 'š', 0xb4: 'Ž', 0xb8: 'ž', 0xbc: 'Œ', 0xbd: 'œ', 0xbe: 'Ÿ' }

function latin1(b: Uint8Array): string {
  let s = ''
  const pas = 8192
  for (let i = 0; i < b.length; i += pas) s += String.fromCharCode(...b.subarray(i, i + pas))
  return s
}

export function decoderXml(b: Uint8Array): string {
  const tete = latin1(b.subarray(0, 200))
  const enc = /encoding\s*=\s*["']([^"']+)["']/i.exec(tete)?.[1]?.toLowerCase() ?? 'utf-8'
  if (enc.includes('utf')) return new TextDecoder('utf-8').decode(b).replace(/^﻿/, '')
  const l1 = latin1(b)
  if (!enc.includes('8859-15') && !enc.includes('latin9') && !enc.includes('latin-9')) return l1
  let s = ''
  for (let i = 0; i < l1.length; i++) s += LATIN9[l1.charCodeAt(i)] ?? l1[i]
  return s
}

/** Un export SIECLE est souvent livré en .zip : on en extrait les .xml. */
export function extraireFichiers(nom: string, contenu: Uint8Array): { nom: string; contenu: Uint8Array }[] {
  if (contenu[0] === 0x50 && contenu[1] === 0x4b) {
    let entrees: Record<string, Uint8Array>
    try {
      entrees = unzipSync(contenu)
    } catch {
      throw new ErreurImport(`« ${nom} » : archive zip illisible.`)
    }
    const xml = Object.entries(entrees).filter(([n]) => /\.xml$/i.test(n) && !n.startsWith('__MACOSX'))
    if (xml.length === 0) throw new ErreurImport(`« ${nom} » ne contient aucun fichier XML.`)
    return xml.map(([n, c]) => ({ nom: n.split('/').pop()!, contenu: c }))
  }
  return [{ nom, contenu }]
}

const analyseur = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: true,
  isArray: (nom) => ['ELEVE', 'STRUCTURES_ELEVE', 'STRUCTURE', 'MEF', 'MATIERE'].includes(nom)
})

type Noeud = Record<string, unknown>
const txt = (n: unknown, cle: string): string | null => {
  if (!n || typeof n !== 'object') return null
  let v = (n as Noeud)[cle]
  if (Array.isArray(v)) v = v[0]
  if (v === undefined || v === null) return null
  if (typeof v === 'object') {
    const t = (v as Noeud)['#text']
    return t === undefined ? null : String(t).trim() || null
  }
  const s = String(v).trim()
  return s || null
}
const att = (n: unknown, cle: string): string | null => txt(n, '@' + cle)
const liste = (n: unknown, ...chemin: string[]): Noeud[] => {
  let c: unknown = n
  for (const k of chemin) {
    if (Array.isArray(c)) c = c[0]
    if (!c || typeof c !== 'object') return []
    c = (c as Noeud)[k]
  }
  if (!c) return []
  return (Array.isArray(c) ? c : [c]) as Noeud[]
}
const sous = (n: unknown, ...chemin: string[]): Noeud | null => {
  let c: unknown = n
  for (const k of chemin) {
    if (!c || typeof c !== 'object') return null
    c = (c as Noeud)[k]
    if (Array.isArray(c)) c = c[0]
  }
  return c && typeof c === 'object' ? (c as Noeud) : null
}

/** 'JJ/MM/AAAA' → 'AAAA-MM-JJ' ; laisse passer 'AAAA-MM-JJ'. */
export function dateIso(d: string | null): string | null {
  if (!d) return null
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(d)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  if (/^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10)
  return null
}

// ------------------------------------------------------------------ types lus

export interface EnteteSiecle {
  type: TypeSiecle
  nom: string
  uai: string | null
  /** '2026' = année 2026-2027 */
  annee: string | null
  dateExport: string | null
}

export interface EleveLu {
  siecleId: string
  nom: string
  prenom: string
  sexe: 'M' | 'F' | null
  dateNaissance: string | null
  dateSortie: string | null
  mef: string | null
  /** null = aucune division ou « Inactifs » */
  division: string | null
}

export interface NomenclatureLue {
  mefs: Record<string, string>
  matieres: Record<string, string>
}

export type SiecleLu =
  | { entete: EnteteSiecle; type: 'siecle_eleves'; eleves: EleveLu[] }
  | { entete: EnteteSiecle; type: 'siecle_nomenclature'; nomenclature: NomenclatureLue }

const RACINES: Record<string, TypeSiecle> = { BEE_ELEVES: 'siecle_eleves', BEE_NOMENCLATURES: 'siecle_nomenclature' }

/** Lit un fichier SIECLE (.xml, ou .zip contenant le .xml). */
export function lireSiecle(nom: string, octets: Uint8Array): SiecleLu {
  const [f] = extraireFichiers(nom, octets)
  let doc: Noeud
  try {
    doc = analyseur.parse(decoderXml(f.contenu)) as Noeud
  } catch {
    throw new ErreurImport(`« ${nom} » n'est pas un fichier XML lisible.`)
  }
  const racine = Object.keys(doc).find((k) => !k.startsWith('?'))
  const type = racine ? RACINES[racine] : undefined
  if (!racine || !type) {
    throw new ErreurImport(`« ${nom} » n'est pas reconnu. Fichiers attendus : ElevesSansAdresses.xml et Nomenclature.xml (exports SIECLE).`)
  }
  const r = doc[racine] as Noeud
  const p = sous(r, 'PARAMETRES')
  const entete: EnteteSiecle = { type, nom, uai: txt(p, 'UAJ'), annee: txt(p, 'ANNEE_SCOLAIRE'), dateExport: dateIso(txt(p, 'DATE_EXPORT')) }
  const d = sous(r, 'DONNEES')
  if (type === 'siecle_eleves') return { entete, type, eleves: lireEleves(d) }
  return { entete, type, nomenclature: lireNomenclature(d) }
}

function lireEleves(d: Noeud | null): EleveLu[] {
  const divisions = new Map<string, string>()
  for (const s of liste(d, 'STRUCTURES', 'STRUCTURES_ELEVE')) {
    const id = att(s, 'ELEVE_ID')
    if (!id) continue
    for (const st of liste(s, 'STRUCTURE')) {
      if ((txt(st, 'TYPE_STRUCTURE') ?? 'D') === 'D' && txt(st, 'CODE_STRUCTURE')) divisions.set(id, txt(st, 'CODE_STRUCTURE')!)
    }
  }
  const res: EleveLu[] = []
  const vus = new Set<string>()
  for (const e of liste(d, 'ELEVES', 'ELEVE')) {
    const siecleId = att(e, 'ELEVE_ID')
    const nom = txt(e, 'NOM_DE_FAMILLE')
    const prenom = txt(e, 'PRENOM')
    if (!siecleId || !nom || !prenom || vus.has(siecleId)) continue
    vus.add(siecleId)
    const div = divisions.get(siecleId) ?? null
    const inactif = !!div && /^inactifs?$/i.test(div)
    const sexe = txt(e, 'CODE_SEXE')
    res.push({
      siecleId,
      nom: (txt(e, 'NOM_USAGE') ?? nom).toUpperCase(),
      prenom,
      sexe: sexe === '1' ? 'M' : sexe === '2' ? 'F' : null,
      dateNaissance: dateIso(txt(e, 'DATE_NAISS')),
      dateSortie: dateIso(txt(e, 'DATE_SORTIE')),
      mef: txt(e, 'CODE_MEF'),
      division: inactif ? null : div
    })
  }
  return res
}

function lireNomenclature(d: Noeud | null): NomenclatureLue {
  const n: NomenclatureLue = { mefs: {}, matieres: {} }
  for (const m of liste(d, 'MEFS', 'MEF')) {
    const code = att(m, 'CODE_MEF')
    if (code) n.mefs[code] = txt(m, 'LIBELLE_EDITION') ?? txt(m, 'LIBELLE_LONG') ?? txt(m, 'FORMATION') ?? code
  }
  for (const m of liste(d, 'MATIERES', 'MATIERE')) {
    const code = att(m, 'CODE_MATIERE')
    if (code) n.matieres[code] = txt(m, 'LIBELLE_EDITION') ?? txt(m, 'LIBELLE_LONG') ?? txt(m, 'LIBELLE_COURT') ?? code
  }
  return n
}
