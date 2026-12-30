#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "O Node.js não está instalado. Veja como instalar no LEIA-ME.txt." >&2
  exit 1
fi
if [ -n "$DISPLAY$WAYLAND_DISPLAY" ]; then exec node iniciar.mjs --abrir; fi
exec node iniciar.mjs
