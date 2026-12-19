#!/usr/bin/env bash
# Прогоняет цепочку книг: рендер страниц PNG (150 dpi, grayscale) -> распознавание -> удаление PNG.
# Использование: ocr-run.sh "id=путь/pdf" ["id=путь/pdf" ...]
# Скрипты лежат отдельно от скачиваемых данных; пути передаются аргументами.
set -u
BIN="/c/Users/lisso/.zcode/preinstalled-tools/production/bin"
TOOLS="$(cd "$(dirname "$0")" && pwd)"
IMG_ROOT="C:/Users/lisso/AppData/Local/Temp/history-ocr-img"
TXT_ROOT="C:/Users/lisso/AppData/Local/Temp/history-ocr-txt"
mkdir -p "$IMG_ROOT" "$TXT_ROOT"

for item in "$@"; do
  id="${item%%=*}"
  pdf="${item#*=}"
  img="$IMG_ROOT/$id"
  txt="$TXT_ROOT/$id.txt"
  if [ -s "$txt" ] && grep -q "^DONE\|=== PAGE" "$txt" 2>/dev/null && [ -f "$txt.done" ]; then echo "SKIP $id (already done)"; continue; fi
  rm -rf "$img"; mkdir -p "$img"; rm -f "$txt" "$txt.done"
  pages=$("$BIN/pdfinfo" "$pdf" 2>/dev/null | grep Pages | tr -dc '0-9')
  echo "START $id pages=$pages $(date +%H:%M:%S)"
  "$BIN/pdftoppm" -gray -png -r 150 "$pdf" "$img/p" 2>&1 | tail -1
  echo "RENDERED $id $(date +%H:%M:%S)"
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$TOOLS/ocr.ps1" -InDir "$img" -OutFile "$txt" 2>&1 | tail -2
  touch "$txt.done"
  rm -rf "$img"
  echo "DONE $id bytes=$(wc -c < "$txt") $(date +%H:%M:%S)"
done
echo "CHAIN COMPLETE"
