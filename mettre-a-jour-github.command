#!/bin/bash
# ------------------------------------------------------------------
#  Fiches de suivi — envoyer la dernière version sur GitHub (Vercel redéploie seul)
#  Gère plusieurs comptes GitHub : on choisit, ou on ajoute, le compte et le dépôt à chaque envoi.
#  Double-cliquez sur ce fichier (clic droit → Ouvrir la première fois).
# ------------------------------------------------------------------
cd "$(dirname "$0")" || exit 1
COMPTES=".comptes-github"        # une ligne par compte : nom ⇥ utilisateur ⇥ propriétaire/dépôt (jamais envoyé sur GitHub)
ACTIF=".compte-github-actif"     # numéro du compte choisi
TAB="$(printf '\t')"

pause() { echo; read -n 1 -s -r -p "Appuyez sur une touche pour fermer cette fenêtre…"; echo; }
fail()  { echo; echo "❌ $1"; pause; exit 1; }
# Pages GitHub ouvertes dans Firefox s'il est installé (le compte GitHub de l'établissement y est connecté),
# sinon dans le navigateur par défaut. L'adresse est aussi affichée pour pouvoir la copier.
ouvrir() {
  echo "   Adresse : $1"
  command -v open >/dev/null 2>&1 || return 0
  if open -Ra Firefox >/dev/null 2>&1; then open -a Firefox "$1" >/dev/null 2>&1; else open "$1" >/dev/null 2>&1; fi
}

nb_comptes() { [ -s "$COMPTES" ] && grep -c . "$COMPTES" || echo 0; }
ligne() { sed -n "${1}p" "$COMPTES"; }
actif() {
  local n; n=$(cat "$ACTIF" 2>/dev/null)
  case "$n" in '' | *[!0-9]*) n=1 ;; esac
  [ "$n" -ge 1 ] && [ "$n" -le "$(nb_comptes)" ] || n=1
  echo "$n"
}

lister() {
  local i=0 a nom util depot
  a=$(actif)
  while IFS="$TAB" read -r nom util depot; do
    [ -n "$depot" ] || continue
    i=$((i + 1))
    if [ "$i" = "$a" ]; then echo "  ➜ $i. $nom   (compte $util → github.com/$depot)"; else echo "    $i. $nom   (compte $util → github.com/$depot)"; fi
  done < "$COMPTES"
}

ajouter() {
  local nom adr depot util defaut r
  echo
  echo "--- Ajouter un compte GitHub ---"
  read -r -p "Adresse du dépôt (ex. https://github.com/collegeprevertwintz/appfichesuivi) : " adr
  depot=$(printf '%s' "$adr" | sed -E 's#^[[:space:]]+##; s#[[:space:]]+$##; s#^(https?://)?([^@/]+@)?(www\.)?github\.com[/:]##; s#^git@github\.com:##; s#\.git$##; s#/+$##')
  if ! printf '%s' "$depot" | grep -Eq '^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$'; then
    echo "❌ Adresse non reconnue. Exemple attendu : https://github.com/nom-du-compte/nom-du-depot"
    return 1
  fi
  defaut=${depot%%/*}
  read -r -p "Nom d'utilisateur GitHub qui publie (Entrée = $defaut) : " util
  [ -n "$util" ] || util=$defaut
  read -r -p "Nom pour s'y retrouver (ex. Établissement ; Entrée = $util) : " nom
  [ -n "$nom" ] || nom=$util
  printf '%s\t%s\t%s\n' "$nom" "$util" "$depot" >> "$COMPTES"
  nb_comptes > "$ACTIF"
  echo "✓ Compte « $nom » ajouté et choisi."
  echo
  echo "À la première publication, un mot de passe sera demandé : il faut coller un « jeton » (token) du compte $util,"
  echo "pas le mot de passe habituel. Pour le créer : connectez-vous sur github.com avec le compte $util, puis"
  echo "Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token :"
  echo "cochez « repo », choisissez une durée (ex. 1 an), puis copiez le jeton (il commence par ghp_)."
  read -r -p "Ouvrir cette page maintenant ? [o/N] " r
  case "$r" in o | O | oui | OUI) ouvrir "https://github.com/settings/tokens/new?scopes=repo&description=Fiches%20de%20suivi" ;; esac
  return 0
}

supprimer() {
  local n
  read -r -p "Numéro du compte à retirer de la liste : " n
  case "$n" in '' | *[!0-9]*) echo "Choix non reconnu."; return ;; esac
  [ "$n" -ge 1 ] && [ "$n" -le "$(nb_comptes)" ] || { echo "Ce numéro n'existe pas."; return; }
  awk -v n="$n" 'NR != n' "$COMPTES" > "$COMPTES.tmp" && mv "$COMPTES.tmp" "$COMPTES"
  echo 1 > "$ACTIF"
  echo "✓ Retiré de la liste (rien n'est effacé sur GitHub)."
}

echo "=== Fiches de suivi : publication sur GitHub ==="
command -v git >/dev/null 2>&1 || fail "Git n'est pas installé. Ouvrez le Terminal et tapez « git » : macOS propose d'installer les outils nécessaires."

# 1. Dépôt local
if [ ! -d .git ]; then
  git init -q -b main 2>/dev/null || { git init -q && git checkout -q -b main; }
fi
if [ -z "$(git config user.email)" ]; then
  read -r -p "Votre nom (pour signer les envois) : " GN
  read -r -p "Votre adresse e-mail : " GE
  git config user.name "$GN"
  git config user.email "$GE"
fi

# 2. Comptes : le dépôt déjà utilisé devient le premier compte de la liste
if [ ! -s "$COMPTES" ]; then
  URL_ACTUELLE=$(git remote get-url origin 2>/dev/null)
  if [ -n "$URL_ACTUELLE" ]; then
    D=$(printf '%s' "$URL_ACTUELLE" | sed -E 's#^https://([^@/]+@)?github\.com/##; s#^git@github\.com:##; s#\.git$##')
    U=$(printf '%s' "$URL_ACTUELLE" | sed -nE 's#^https://([^@/]+)@github\.com/.*#\1#p')
    [ -n "$U" ] || U=${D%%/*}
    printf '%s\t%s\t%s\n' "$U" "$U" "$D" > "$COMPTES"
    echo 1 > "$ACTIF"
  fi
fi

while true; do
  if [ "$(nb_comptes)" -eq 0 ]; then
    echo
    echo "Aucun compte GitHub n'est encore enregistré."
    ajouter || continue
  fi
  echo
  echo "Comptes GitHub enregistrés :"
  lister
  echo
  echo "  Entrée = publier avec le compte ➜    numéro = choisir un autre compte"
  read -r -p "  a = ajouter un compte    s = retirer un compte    q = quitter : " C
  case "$C" in
    '') break ;;
    a | A) ajouter ;;
    s | S) supprimer ;;
    q | Q) exit 0 ;;
    *[!0-9]*) echo "Choix non reconnu." ;;
    *)
      if [ "$C" -ge 1 ] && [ "$C" -le "$(nb_comptes)" ]; then echo "$C" > "$ACTIF"; else echo "Ce numéro n'existe pas."; fi
      ;;
  esac
done

IFS="$TAB" read -r NOM UTIL DEPOT <<< "$(ligne "$(actif)")"
URL="https://$UTIL@github.com/$DEPOT.git"
if git remote get-url origin >/dev/null 2>&1; then git remote set-url origin "$URL"; else git remote add origin "$URL"; fi
echo
echo "→ Compte « $NOM » : publication de $UTIL vers github.com/$DEPOT"

# 3. Sécurité : aucun fichier de données d'élèves
git add -A
BAD=$(git diff --cached --name-only | grep -Ei '\.(xlsx|xls|csv|xml)$')
if [ -n "$BAD" ]; then
  git reset -q
  fail "Fichiers de données détectés, publication annulée pour protéger les données des élèves :
$BAD"
fi
if git diff --cached --quiet; then
  echo "→ Aucune modification à enregistrer."
else
  read -r -p "Description de la mise à jour (Entrée = date du jour) : " MSG
  [ -n "$MSG" ] || MSG="Mise à jour du $(date '+%d/%m/%Y à %H:%M')"
  git commit -q -m "$MSG" || fail "L'enregistrement (commit) a échoué."
fi

# 4. Envoi
echo "→ Envoi vers GitHub…"
echo "  (Si un mot de passe est demandé : collez le jeton du compte $UTIL puis Entrée."
echo "   Rien ne s'affiche pendant la saisie, c'est normal. macOS le retient ensuite.)"
JOURNAL=$(mktemp)
git push -u origin main 2>&1 | tee "$JOURNAL"
CODE=${PIPESTATUS[0]}

if [ "$CODE" -ne 0 ]; then
  if grep -Eqi 'fetch first|non-fast-forward|rejected' "$JOURNAL"; then
    echo
    echo "⚠️  Le dépôt github.com/$DEPOT contient déjà des fichiers qui ne viennent pas de ce dossier"
    echo "   (par exemple un README créé par GitHub à la création du dépôt)."
    read -r -p "   Les remplacer par l'application ? [o/N] " R
    case "$R" in
      o | O | oui | OUI)
        git push --force -u origin main || { rm -f "$JOURNAL"; fail "L'envoi a échoué. Copiez les lignes ci-dessus et envoyez-les à Claude."; }
        CODE=0
        ;;
      *) rm -f "$JOURNAL"; fail "Envoi annulé : rien n'a été modifié sur GitHub." ;;
    esac
  elif grep -Eqi 'authentication failed|invalid username|invalid credentials|403|permission to .* denied' "$JOURNAL"; then
    # on oublie le jeton refusé pour qu'il soit redemandé la prochaine fois
    printf 'protocol=https\nhost=github.com\nusername=%s\n\n' "$UTIL" | git credential reject 2>/dev/null
    rm -f "$JOURNAL"
    fail "GitHub a refusé le jeton du compte $UTIL (jeton erroné, expiré, ou sans la case « repo »,
   ou ce compte n'a pas le droit d'écrire dans $DEPOT). Le jeton enregistré a été oublié :
   relancez ce fichier et collez un nouveau jeton."
  elif grep -Eqi 'not found|does not exist' "$JOURNAL"; then
    echo
    echo "⚠️  GitHub ne trouve pas le dépôt github.com/$DEPOT pour le compte $UTIL."
    echo "   Soit il n'existe pas encore : créez-le (privé, SANS README) avec le compte ${DEPOT%%/*},"
    echo "   soit le compte $UTIL n'y a pas accès."
    read -r -p "   Ouvrir la page de création de dépôt ? [o/N] " R
    case "$R" in o | O | oui | OUI) ouvrir "https://github.com/new?name=${DEPOT#*/}&visibility=private" ;; esac
    rm -f "$JOURNAL"
    fail "Relancez ce fichier une fois le dépôt créé."
  else
    rm -f "$JOURNAL"
    fail "L'envoi a échoué. Copiez les lignes ci-dessus (en anglais) et envoyez-les à Claude."
  fi
fi
rm -f "$JOURNAL"

echo
echo "✅ Publié sur https://github.com/$DEPOT"
echo "   Le projet Vercel relié à ce dépôt met le site à jour dans la minute qui suit."
pause
