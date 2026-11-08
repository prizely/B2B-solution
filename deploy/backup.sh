#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${BACKUP_DIR:?Set an absolute BACKUP_DIR outside the application}"
: "${BACKUP_REMOTE:?Set a company SSH target and path, for example backup@host:/backups/education}"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
target="$BACKUP_DIR/$stamp"
mkdir -p "$target"
# Pause app writes so the database and media archive represent the same content.
docker compose stop app worker
trap 'docker compose start app worker >/dev/null' EXIT
docker compose exec -T db pg_dump -U b2b_app -d b2b_solution -Fc > "$target/database.dump"
docker compose run --rm --no-deps --entrypoint tar app -czf - -C /data media > "$target/media.tar.gz"
docker compose start app worker
trap - EXIT
rsync -a "$target/" "$BACKUP_REMOTE/$stamp/"
# Remove only date-named directories under the explicitly supplied backup root.
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '20??????T??????Z' -mtime +13 -exec rm -rf -- {} +
