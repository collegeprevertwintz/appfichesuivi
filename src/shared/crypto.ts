/**
 * Chiffrement de bout en bout (Web Crypto, dans le navigateur).
 *
 * - Une clé d'établissement (AES-GCM 256 bits) chiffre toutes les données. Elle est créée dans le navigateur
 *   de l'équipe de direction à l'initialisation et n'est jamais envoyée en clair au serveur.
 * - Chaque mot de passe de rôle (direction, PP délégués, professeurs) est étiré par PBKDF2 (600 000 tours).
 *   La première moitié du résultat « enveloppe » la clé d'établissement (AES-KW) ; la seconde sert de jeton
 *   d'authentification, dont le serveur ne garde qu'une empreinte. Le serveur ne voit jamais le mot de passe.
 * - La clé de secours (imprimée à l'initialisation) est la clé d'établissement elle-même, en clair : elle permet
 *   de redéfinir le mot de passe de la direction s'il est perdu.
 */
import { gunzipSync, gzipSync } from 'fflate'

export const ITERATIONS = 600_000
const enc = new TextEncoder()
const dec = new TextDecoder()

// ------------------------------------------------------------------ base64

export function versB64(u: Uint8Array): string {
  let s = ''
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192))
  return btoa(s)
}

export function deB64(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s)
  const u = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i)
  return u
}

export const aleatoire = (n: number): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(n))
export const nouveauSel = () => versB64(aleatoire(16))

// ------------------------------------------------------------------ mots de passe

export interface Derivation {
  /** clé qui enveloppe la clé d'établissement (jamais envoyée) */
  kek: CryptoKey
  /** jeton d'authentification envoyé au serveur */
  auth: string
}

export async function deriver(motDePasse: string, sel: string, iterations = ITERATIONS): Promise<Derivation> {
  const base = await crypto.subtle.importKey('raw', enc.encode(motDePasse.normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deB64(sel), iterations }, base, 512))
  const kek = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-KW', false, ['wrapKey', 'unwrapKey'])
  return { kek, auth: versB64(bits.slice(32)) }
}

// ------------------------------------------------------------------ clé d'établissement

export function nouvelleCle(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']) as Promise<CryptoKey>
}

/** La clé d'établissement doit être exportable (créée par `nouvelleCle` ou ouverte avec `exportable`). */
export async function envelopper(cle: CryptoKey, kek: CryptoKey): Promise<string> {
  return versB64(new Uint8Array(await crypto.subtle.wrapKey('raw', cle, kek, 'AES-KW')))
}

export class MotDePasseIncorrect extends Error {
  constructor() {
    super('Mot de passe incorrect.')
  }
}

export async function desenvelopper(enveloppe: string, kek: CryptoKey, exportable = false): Promise<CryptoKey> {
  try {
    return await crypto.subtle.unwrapKey('raw', deB64(enveloppe), kek, 'AES-KW', { name: 'AES-GCM' }, exportable, ['encrypt', 'decrypt'])
  } catch {
    throw new MotDePasseIncorrect()
  }
}

/** Tout ce qu'il faut envoyer au serveur pour créer ou changer le mot de passe d'un rôle. */
export async function preparerRole(motDePasse: string, cle: CryptoKey): Promise<{ sel: string; iterations: number; auth: string; cle: string }> {
  const sel = nouveauSel()
  const { kek, auth } = await deriver(motDePasse, sel)
  return { sel, iterations: ITERATIONS, auth, cle: await envelopper(cle, kek) }
}

// ------------------------------------------------------------------ données

/**
 * Chiffre un objet (JSON compressé). `contexte` (ex. « referentiel ») est lié au chiffré :
 * un bloc ne peut pas être déchiffré sous un autre nom.
 */
export async function chiffrer(cle: CryptoKey, objet: unknown, contexte: string): Promise<string> {
  const iv = aleatoire(12)
  const clair = gzipSync(enc.encode(JSON.stringify(objet)), { level: 6 })
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(contexte) }, cle, clair))
  const out = new Uint8Array(12 + ct.length)
  out.set(iv)
  out.set(ct, 12)
  return versB64(out)
}

export async function dechiffrer<T>(cle: CryptoKey, texte: string, contexte: string): Promise<T> {
  const b = deB64(texte)
  let clair: Uint8Array
  try {
    clair = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: enc.encode(contexte) }, cle, b.slice(12)))
  } catch {
    throw new Error('Données illisibles avec cette clé (mot de passe changé entre-temps ?). Reconnectez-vous.')
  }
  return JSON.parse(dec.decode(gunzipSync(clair))) as T
}

// ------------------------------------------------------------------ clé de secours

const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sans I, O, 0, 1 : pas de confusion à la relecture

function versB32(u: Uint8Array): string {
  let bits = 0
  let val = 0
  let s = ''
  for (const o of u) {
    val = (val << 8) | o
    bits += 8
    while (bits >= 5) {
      s += B32[(val >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) s += B32[(val << (5 - bits)) & 31]
  return s
}

function deB32(s: string): Uint8Array {
  const out: number[] = []
  let bits = 0
  let val = 0
  for (const ch of s) {
    const i = B32.indexOf(ch)
    if (i < 0) throw new Error('Clé de secours invalide.')
    val = (val << 5) | i
    bits += 5
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

/** Clé de secours lisible : 52 caractères en groupes de 4 (ex. « ABCD-EFGH-… »). */
export async function cleDeSecours(cle: CryptoKey): Promise<string> {
  const brut = new Uint8Array(await crypto.subtle.exportKey('raw', cle))
  return versB32(brut).match(/.{1,4}/g)!.join('-')
}

export async function ouvrirCleDeSecours(texte: string): Promise<CryptoKey> {
  const propre = texte.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (propre.length !== 52) throw new Error('Clé de secours incomplète : il faut 52 caractères (sans compter les tirets).')
  const brut = deB32(propre).slice(0, 32)
  if (brut.length !== 32) throw new Error('Clé de secours incomplète : vérifiez les 52 caractères.')
  return crypto.subtle.importKey('raw', brut, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt'])
}

/** Preuve de possession de la clé d'établissement (pour la récupération) : le serveur en garde l'empreinte. */
export async function preuveDeCle(cle: CryptoKey): Promise<string> {
  const brut = new Uint8Array(await crypto.subtle.exportKey('raw', cle))
  const m = new Uint8Array([...enc.encode('fichesuivi/recuperation/'), ...brut])
  return versB64(new Uint8Array(await crypto.subtle.digest('SHA-256', m)))
}
