#!/bin/sh
# Monte le Moodle 3.11 de développement. Peut être relancé. Prérequis : Colima démarré (colima start).
set -eu
cd "$(dirname "$0")"

# Mots de passe d'essai tirés au hasard au premier lancement
if [ ! -f .env ]; then
  hasard() { LC_ALL=C tr -dc 'a-z0-9' </dev/urandom | head -c 12; }
  umask 077
  printf 'MOODLE_SOURCE=%s\nMOODLE_BASE_MDP=%s\nMOODLE_MDP=Essai-%s1\n' "$HOME/moodle-piscine" "$(hasard)" "$(hasard)" > .env
fi
. ./.env

[ -d "$MOODLE_SOURCE/lib" ] || git clone --depth 1 --branch MOODLE_311_STABLE https://github.com/moodle/moodle.git "$MOODLE_SOURCE"
cp config.php "$MOODLE_SOURCE/config.php"

docker-compose up -d
docker-compose exec -T web chown -R www-data:www-data /var/www/moodledata

en_www() { docker-compose exec -T -u www-data -e MOODLE_MDP="$MOODLE_MDP" web "$@"; }

echo "Attente de la base…"
until docker-compose exec -T base mysqladmin ping -u moodle -p"$MOODLE_BASE_MDP" --silent >/dev/null 2>&1; do sleep 2; done

if ! en_www php admin/cli/cfg.php --name=version >/dev/null 2>&1; then
  en_www php admin/cli/install_database.php --agree-license --adminpass="$MOODLE_MDP" \
    --adminemail=admin@exemple.fr --fullname="Moodle Piscine (essai)" --shortname=essai
fi

# Installe ou met à jour les plugins présents (à relancer après un changement de version.php)
en_www php admin/cli/upgrade.php --non-interactive

docker-compose cp donnees-essai.php web:/tmp/donnees-essai.php
en_www php /tmp/donnees-essai.php

echo "Moodle : http://localhost:8080   comptes : admin, prof, eleve, autre   mot de passe : voir moodle/.env"
