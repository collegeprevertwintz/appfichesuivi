import { describe, expect, it } from 'vitest'
import { chiffrer, cleDeSecours, dechiffrer, deriver, desenvelopper, envelopper, MotDePasseIncorrect, nouveauSel, nouvelleCle, ouvrirCleDeSecours, preuveDeCle } from '../src/shared/crypto'

const TOURS = 1000 // rapide en test ; 600 000 dans l'application

describe('chiffrement', () => {
  it("enveloppe la clé d'établissement avec un mot de passe et la rouvre", async () => {
    const cle = await nouvelleCle()
    const sel = nouveauSel()
    const d = await deriver('cheval-correct', sel, TOURS)
    const env = await envelopper(cle, d.kek)
    const rouverte = await desenvelopper(env, (await deriver('cheval-correct', sel, TOURS)).kek)
    const c = await chiffrer(cle, { eleve: 'Léa', notes: [1, 2, 3] }, 'referentiel')
    expect(await dechiffrer(rouverte, c, 'referentiel')).toEqual({ eleve: 'Léa', notes: [1, 2, 3] })
    await expect(desenvelopper(env, (await deriver('mauvais', sel, TOURS)).kek)).rejects.toBeInstanceOf(MotDePasseIncorrect)
  })

  it('le jeton envoyé au serveur ne permet pas de rouvrir la clé et dépend du sel', async () => {
    const a = await deriver('motdepasse', nouveauSel(), TOURS)
    const b = await deriver('motdepasse', nouveauSel(), TOURS)
    expect(a.auth).not.toEqual(b.auth)
    expect(a.auth).toHaveLength(44)
  })

  it('un bloc ne se déchiffre que sous son nom', async () => {
    const cle = await nouvelleCle()
    const c = await chiffrer(cle, [1], 'referentiel')
    await expect(dechiffrer(cle, c, 'fiches')).rejects.toThrow()
    expect(await chiffrer(cle, [1], 'referentiel')).not.toEqual(c)
  })

  it('clé de secours : aller-retour et preuve identique', async () => {
    const cle = await nouvelleCle()
    const texte = await cleDeSecours(cle)
    expect(texte).toMatch(/^([A-Z2-9]{4}-){12}[A-Z2-9]{4}$/)
    const r = await ouvrirCleDeSecours(texte.toLowerCase().replace(/-/g, ' '))
    expect(await preuveDeCle(r)).toEqual(await preuveDeCle(cle))
    const c = await chiffrer(cle, 'ok', 'x')
    expect(await dechiffrer(r, c, 'x')).toBe('ok')
    await expect(ouvrirCleDeSecours(texte.slice(0, 20))).rejects.toThrow(/52 caractères/)
  })
})
