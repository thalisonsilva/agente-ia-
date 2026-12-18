#!/usr/bin/env bash
# Copia os protocolos (data/) e as configurações (.env) para uma pasta de backup.
# Guarda os últimos 30 dias. Uso: ./scripts/backup.sh [pasta-de-destino]
# Veja docs/DEPLOY-SERVIDOR-CASEIRO.md (seção "Backups") para agendar todo dia.
set -euo pipefail

PROJETO="$(cd "$(dirname "$0")/.." && pwd)"
DESTINO="${1:-$HOME/backups-agente}"
DIAS_GUARDADOS=30
DATA="$(date +%Y-%m-%d_%H%M)"

mkdir -p "$DESTINO"
ARQUIVO="$DESTINO/agente-$DATA.tar.gz"

# O agente grava o banco de forma atômica (arquivo temporário + rename),
# então dá para copiar com ele rodando.
tar -czf "$ARQUIVO" -C "$PROJETO" data .env empresa.md
chmod 600 "$ARQUIVO"   # o .env tem senhas: só o seu usuário pode ler

find "$DESTINO" -name 'agente-*.tar.gz' -mtime +"$DIAS_GUARDADOS" -delete

echo "Backup salvo em $ARQUIVO"
