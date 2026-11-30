#!/bin/bash
# ------------------------------------------------------------------
#  Fiches de suivi — envoyer la dernière version sur GitHub (Vercel redéploie seul)
# ------------------------------------------------------------------
cd "$(dirname "$0")" || exit 1
pause() { echo; read -n 1 -s -r -p "Appuyez sur une touche pour fermer cette fenêtre…"; echo; }
fail()  { echo; echo "❌ $1"; pause; exit 1; }

echo "=== Fiches de suivi : publication ==="
command -v git >/dev/null 2>&1 || fail "Git n'est pas installé."
[ -d .git ] && git remote get-url origin >/dev/null 2>&1 || fail "Le dépôt n'existe pas encore : lancez d'abord creer-depot.command."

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
echo "→ Envoi vers GitHub…"
git push -u origin main || fail "L'envoi a échoué (identifiants GitHub ?)."
echo
echo "✅ Publié. Vercel met le site à jour dans la minute qui suit."
pause
