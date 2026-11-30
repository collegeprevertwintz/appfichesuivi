/** Appels au serveur (/api/…). Le jeton de session est ajouté automatiquement. */
export class ErreurApi extends Error {
  constructor(public statut: number, message: string) {
    super(message)
  }
}

let jetonCourant: string | null = null
export const definirJeton = (j: string | null) => {
  jetonCourant = j
}

/** Appelé quand le serveur répond 401 (session expirée, mot de passe changé) */
let surDeconnexion: (() => void) | null = null
export const quandSessionExpire = (f: () => void) => {
  surDeconnexion = f
}

export async function appel<T>(methode: 'GET' | 'POST' | 'PUT', route: string, corps?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/${route}`, {
      method: methode,
      headers: { 'content-type': 'application/json', ...(jetonCourant ? { authorization: `Bearer ${jetonCourant}` } : {}) },
      body: corps === undefined ? undefined : JSON.stringify(corps)
    })
  } catch {
    throw new ErreurApi(0, 'Pas de connexion au serveur. Vérifiez le réseau.')
  }
  const json = (await r.json().catch(() => ({}))) as { erreur?: string }
  if (!r.ok) {
    if (r.status === 401 && jetonCourant && route !== 'connexion') surDeconnexion?.()
    throw new ErreurApi(r.status, json.erreur ?? `Erreur ${r.status}.`)
  }
  return json as T
}
