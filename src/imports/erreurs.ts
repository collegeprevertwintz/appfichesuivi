/** Erreur d'import compréhensible par l'utilisateur (message affiché tel quel). */
export class ErreurImport extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErreurImport'
  }
}
