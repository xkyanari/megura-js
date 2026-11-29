#!/usr/bin/env bash


























set -euo pipefail


umask 022

cd "${REPO_DIR:-$(dirname "$0")/..}"

BRANCH="${DEPLOY_BRANCH:-main}"
IMAGE="megura-bot"
CONTAINER="megura-bot"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-180}"
HEALTH_POLL="${HEALTH_POLL:-5}"

HEALTH_WAIT="${HEALTH_WAIT:-20}"
KEEP_BACKUPS="${KEEP_BACKUPS:-10}"
COMMANDS_TIMEOUT="${COMMANDS_TIMEOUT:-120}"
PREFLIGHT="${PREFLIGHT:-scripts/docker-preflight.sh}"
FORCE=false
TARGET=""
for arg in "$@"; do
	case "$arg" in
		--force) FORCE=true ;;
		*) TARGET="$arg" ;;
	esac
done


OWNER="${DEPLOY_OWNER:-}"
if [ "$(id -u)" = 0 ] && [ -n "$OWNER" ] && [ "$OWNER" != root ]; then
	OWNER_HOME=$(getent passwd "$OWNER" | cut -d: -f6)
	[ -n "$OWNER_HOME" ] || { echo "No such user: $OWNER" >&2; exit 1; }
	as_owner() { runuser -u "$OWNER" -- env HOME="$OWNER_HOME" "$@"; }
else
	as_owner() { "$@"; }
fi
git() { as_owner env git "$@"; }

compose() { docker compose -f docker-compose.yml "$@"; }

as_owner mkdir -p logs backups
as_owner touch logs/update.lock
exec 9>>logs/update.lock
if ! flock -n 9; then
	echo "Another update is already running." >&2
	exit 1
fi
exec > >(as_owner tee -a logs/update.log) 2>&1

step() { printf '\n[%s] %s\n' "$(date -u '+%F %T UTC')" "$*"; }
die() { printf '[%s] FAILED: %s\n' "$(date -u '+%F %T UTC')" "$*" >&2; exit 1; }

step "Checking for updates on $BRANCH"
git fetch --quiet origin "$BRANCH"
OLD=$(git rev-parse HEAD)
if [ -n "$TARGET" ]; then
	
	[[ "$TARGET" =~ ^[0-9a-f]{7,40}$ ]] || die "not a commit ID: $TARGET"
	NEW=$(git rev-parse --verify --quiet "$TARGET^{commit}") || die "commit $TARGET isn't in this checkout's history (git fetch)"
	git merge-base --is-ancestor "$NEW" "origin/$BRANCH" || die "commit $TARGET isn't on $BRANCH"
	if git merge-base --is-ancestor "$NEW" "$OLD" && [ "$FORCE" = false ]; then
		echo "Already running $(git log -1 --format='%h %s'), which includes $(git rev-parse --short "$NEW")."
		exit 0
	fi
else
	NEW=$(git rev-parse "origin/$BRANCH")
fi
if [ "$OLD" = "$NEW" ] && [ "$FORCE" = false ]; then
	echo "Already up to date ($(git log -1 --format='%h %s'))."
	exit 0
fi
if ! git diff --quiet || ! git diff --cached --quiet; then
	die "this checkout has local changes to tracked files; commit or discard them first (git status)"
fi
git merge --quiet --ff-only "$NEW" || die "can't fast-forward to $(git rev-parse --short "$NEW") (local commits?)"
echo "$(git log -1 --format='%h' "$OLD") → $(git log -1 --format='%h %s')"


revert_code() {
	git reset --quiet --keep "$OLD" && echo "Code is back at $(git log -1 --format='%h %s')."
}



RUNNING_IMAGE=$(docker inspect -f '{{.Image}}' "$CONTAINER" 2>/dev/null || true)


restore_latest() {
	if [ -n "$RUNNING_IMAGE" ]; then docker tag "$RUNNING_IMAGE" "$IMAGE:latest"; fi
}


start_previous() {
	revert_code
	if [ -n "$RUNNING_IMAGE" ]; then
		restore_latest
		compose up -d --no-build && echo "The previous version is running again."
	fi
}




BOT_STOPPED=false
interrupted() {
	trap '' INT TERM HUP
	set +e
	
	exec > >(as_owner tee -a logs/update.log >/dev/null) 2>&1
	step "Interrupted; putting the previous version back"
	docker rm -f "$CONTAINER-commands" >/dev/null 2>&1
	if [ "$BOT_STOPPED" = true ]; then
		compose down
		start_previous
	else
		restore_latest
		revert_code
	fi
	die "the update was interrupted${BACKUP:+. The database backup from before any migrations is $BACKUP}"
}
trap interrupted INT TERM HUP

step "Pre-flight check"


if ! PREFLIGHT_SCRIPT=$(git show "$NEW:$PREFLIGHT") || ! bash -c "$PREFLIGHT_SCRIPT" "$PREFLIGHT"; then
	revert_code
	die "the pre-flight check found problems (listed above); the bot was not touched"
fi

step "Building the new image (the bot keeps running)"
if [ -n "$RUNNING_IMAGE" ]; then docker tag "$RUNNING_IMAGE" "$IMAGE:previous"; fi
if ! compose build; then
	restore_latest
	revert_code
	die "the build failed; the bot was not touched"
fi

step "Backing up the database"
config() { python3 -c "import json, sys; c = json.load(open('config.json')); print(c.get(sys.argv[1]) or sys.argv[2])" "$1" "${2:-}"; }
if ! { DB_HOST=$(config mysql_host 127.0.0.1) && DB_PORT=$(config mysql_port 3306) && DB_USER=$(config mysql_dbuser) \
	&& DB_NAME=$(config mysql_dbname) && DB_PASS=$(config mysql_dbpass); }; then
	restore_latest
	revert_code
	die "couldn't read the database settings from config.json"
fi
DUMP=$(command -v mysqldump || command -v mariadb-dump || true)
[ -n "$DUMP" ] || { restore_latest; revert_code; die "mysqldump (or mariadb-dump) isn't installed; install mysql-client, or the backup can't be made"; }
BACKUP="backups/$DB_NAME-$(date -u '+%Y%m%d-%H%M%S')-$(git rev-parse --short "$OLD").sql.gz"

if ! MYSQL_PWD="$DB_PASS" "$DUMP" --single-transaction --no-tablespaces --routines \
	-h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" "$DB_NAME" | gzip | as_owner sh -c 'umask 077 && cat > "$1"' sh "$BACKUP"; then
	rm -f "$BACKUP"
	restore_latest
	revert_code
	die "the backup failed; the bot was not touched"
fi
echo "Saved $BACKUP ($(du -h "$BACKUP" | cut -f1))."
{ ls -1t backups/*.sql.gz 2>/dev/null || true; } | tail -n +"$((KEEP_BACKUPS + 1))" | xargs -r rm -f

step "Stopping the bot"
BOT_STOPPED=true
compose down

step "Running database migrations"
if ! compose run --rm bot node scripts/migrate.js; then
	start_previous
	die "a migration failed. The database backup from just before is $BACKUP (restore: gunzip -c $BACKUP | mysql -u $DB_USER -p $DB_NAME)"
fi

step "Registering slash commands (up to ${COMMANDS_TIMEOUT}s)"


COMMANDS_OK=true
if ! timeout "$COMMANDS_TIMEOUT" docker compose -f docker-compose.yml run --rm --name "$CONTAINER-commands" bot node deploy.js; then
	COMMANDS_OK=false
	docker rm -f "$CONTAINER-commands" >/dev/null 2>&1 || true
fi

step "Starting the bot and waiting for it to be healthy (up to ${HEALTH_TIMEOUT}s)"
compose up -d --no-build


HEALTHY=false
STARTED=$SECONDS
while :; do
	STATE=$(docker inspect -f '{{.State.Running}} {{.RestartCount}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$CONTAINER" 2>/dev/null || echo "false 0 none")
	read -r RUNNING RESTARTS HEALTH <<<"$STATE"
	if [ "$RUNNING" != "true" ] || [ "$RESTARTS" != "0" ] || [ "$HEALTH" = "unhealthy" ]; then break; fi
	if [ "$HEALTH" = "healthy" ]; then HEALTHY=true; break; fi
	if [ "$HEALTH" = "none" ] && [ $((SECONDS - STARTED)) -ge "$HEALTH_WAIT" ]; then HEALTHY=true; break; fi
	if [ $((SECONDS - STARTED)) -ge "$HEALTH_TIMEOUT" ]; then HEALTH="still ${HEALTH} after ${HEALTH_TIMEOUT}s"; break; fi
	sleep "$HEALTH_POLL"
done
if [ "$HEALTHY" = false ]; then
	echo "State: running=$RUNNING restarts=$RESTARTS health=$HEALTH"
	compose logs --tail 40 bot || true
	compose down || true
	start_previous
	die "the new version didn't become healthy (logs above). Migrations already ran; the backup from before them is $BACKUP"
fi
trap - INT TERM HUP
echo "Running $(git log -1 --format='%h %s')."

docker image prune -f >/dev/null || true

if [ "$COMMANDS_OK" = false ]; then
	die "the bot is running, but registering slash commands failed or took over ${COMMANDS_TIMEOUT}s (see above); retry with: docker compose -f docker-compose.yml run --rm bot node deploy.js"
fi
step "Update complete"
