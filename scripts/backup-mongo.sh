#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/../.env"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/catalog-amcg}"
BACKUP_RETENCAO_DIAS="${BACKUP_RETENCAO_DIAS:-14}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Arquivo .env não encontrado em $ENV_FILE" >&2
  exit 1
fi

MONGO_URI="$(grep '^MONGO_URI=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r' || true)"
MONGO_URI="${MONGO_URI#\"}"
MONGO_URI="${MONGO_URI%\"}"
MONGO_URI="${MONGO_URI#\'}"
MONGO_URI="${MONGO_URI%\'}"

if [[ -z "$MONGO_URI" ]]; then
  echo "MONGO_URI não definido em $ENV_FILE" >&2
  exit 1
fi
export MONGO_URI

mkdir -p "$BACKUP_DIR"
ARQUIVO="$BACKUP_DIR/catalog-amcg-$(date +%Y-%m-%d_%H%M).archive.gz"

if ! docker run --rm -e MONGO_URI mongo:7 \
  sh -c 'mongodump --uri="$MONGO_URI" --archive --gzip' > "$ARQUIVO"; then
  rm -f "$ARQUIVO"
  echo "Falha no mongodump; backup parcial removido." >&2
  exit 1
fi

echo "Backup salvo em $ARQUIVO"

find "$BACKUP_DIR" -maxdepth 1 -type f -name 'catalog-amcg-*.archive.gz' \
  -mtime +"$BACKUP_RETENCAO_DIAS" -delete
