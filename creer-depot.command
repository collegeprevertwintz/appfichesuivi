#!/bin/bash
# ------------------------------------------------------------------
#  Fiches de suivi — création du dépôt GitHub et premier envoi
#  Double-cliquez sur ce fichier (clic droit → Ouvrir la première fois).
# ------------------------------------------------------------------
cd "$(dirname "$0")" || exit 1
DEPOT="SebTheGeek68/AppFicheSuivi"
URL="https://github.com/$DEPOT.git"

pause() { echo; read -n 1 -s -r -p "Appuyez sur une touche pour fermer cette fenêtre…"; echo; }
fail()  { echo; echo "❌ $1"; pause; exit 1; }

echo "=== Fiches de suivi : création du dépôt $DEPOT ==="
command -v git >/dev/null 2>&1 || fail "Git n'est pas installé. Ouvrez le Terminal et tapez « git » : macOS propose d'installer les outils nécessaires."

# 1. Dépôt local
if [ ! -d .git ]; then
  git init -q -b main 2>/dev/null || { git init -q && git checkout -q -b main; }
fi
if [ -z "$(git config user.email)" ]; then
  read -r -p "Votre nom (pour signer les envois) : " GN
  read -r -p "Votre adresse e-mail GitHub : " GE
  git config user.name "$GN"; git config user.email "$GE"
fi

# 2. Sécurité : aucun fichier de données d'élèves
git add -A
BAD=$(git diff --cached --name-only | grep -Ei '\.(xlsx|xls|csv|xml)$')
if [ -n "$BAD" ]; then
  git reset -q
  fail "Fichiers de données détectés, envoi annulé pour protéger les données des élèves :
$BAD"
fi
git diff --cached --quiet || git commit -q -m "Étape 1 : socle, chiffrement, imports SIECLE et EDT MBN" || fail "L'enregistrement (commit) a échoué."

# 3. Dépôt GitHub (privé)
git remote get-url origin >/dev/null 2>&1 && git remote set-url origin "$URL" || git remote add origin "$URL"
echo "→ Vérification du dépôt sur GitHub…"
if GIT_TERMINAL_PROMPT=0 git ls-remote origin >/dev/null 2>&1; then
  echo "   Le dépôt existe déjà."
else
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    echo "→ Création du dépôt privé avec l'outil gh…"
    gh repo create "$DEPOT" --private --description "Fiches de suivi des élèves" || echo "⚠️  gh n'a pas pu créer le dépôt : on passe par la page web."
  fi
  if ! GIT_TERMINAL_PROMPT=0 git ls-remote origin >/dev/null 2>&1; then
    echo
    echo "👉 Le dépôt n'existe pas encore sur GitHub. Une page va s'ouvrir dans votre navigateur :"
    echo "   vérifiez que le nom est « AppFicheSuivi », laissez « Private », NE cochez PAS « Add a README »,"
    echo "   puis cliquez sur « Create repository ». (Si GitHub dit que le dépôt existe déjà, fermez simplement la page.)"
    open "https://github.com/new?name=AppFicheSuivi&visibility=private" 2>/dev/null
    echo
    read -r -p "Quand c'est fait, revenez ici et appuyez sur Entrée… " _
  fi
fi

# 4. Envoi
echo "→ Envoi vers GitHub (si une fenêtre demande vos identifiants : votre nom d'utilisateur GitHub,"
echo "  et comme mot de passe un « Personal access token » créé sur github.com/settings/tokens)…"
if ! git push -u origin main; then
  fail "L'envoi a échoué. Copiez les lignes ci-dessus (en anglais) et envoyez-les à Claude."
fi

echo
echo "✅ Code envoyé : https://github.com/$DEPOT"
echo "Étape suivante : importez-le sur vercel.com (voir README.md, « Mise en ligne »)."
pause
