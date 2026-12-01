#!/bin/bash
# ------------------------------------------------------------------
#  Fiches de suivi — premier envoi sur GitHub.
#  Tout se fait désormais dans mettre-a-jour-github.command (choix ou ajout du compte GitHub, création du dépôt, envoi).
# ------------------------------------------------------------------
exec "$(dirname "$0")/mettre-a-jour-github.command"
