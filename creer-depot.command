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
if ! git remote get-url origin >/dev/null 2>&1; then
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    echo "→ Création du dépôt privé sur GitHub…"
    gh repo create "$DEPOT" --private --description "Fiches de suivi des élèves" >/dev/null 2>&1 || echo "ℹ️  Le dépôt existe peut-être déjà : on continue."
  else
    echo
    echo "Le dépôt doit être créé sur github.com (privé, VIDE, sans README)."
    echo "La page de création va s'ouvrir avec le bon nom : cliquez sur « Create repository »."
    open "https://github.com/new?name=AppFicheSuivi&visibility=private&description=Fiches%20de%20suivi%20des%20%C3%A9l%C3%A8ves" 2>/dev/null
    read -r -p "Appuyez sur Entrée une fois le dépôt créé… " _
  fi
  git remote add origin "$URL" || fail "Adresse refusée par Git."
fi

# 4. Envoi
echo "→ Envoi vers GitHub…"
git push -u origin main || fail "L'envoi a échoué. Causes fréquentes : identifiants GitHub non saisis (utilisez un « Personal access token » comme mot de passe), ou dépôt non vide."

echo
echo "✅ Dépôt créé et envoyé : https://github.com/$DEPOT"
echo "Étape suivante : importez-le sur vercel.com (voir README.md, « Mise en ligne »)."
pause
