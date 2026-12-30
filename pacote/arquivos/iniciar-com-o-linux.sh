#!/bin/sh
# Mantém o programa ligado em segundo plano, inclusive depois de reiniciar. Use "remover" para desfazer.
set -e
pasta=$(cd "$(dirname "$0")" && pwd)
unidade="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/estoque-componentes.service"

if [ "$(id -u)" = 0 ]; then
  echo "Execute sem sudo, com o seu usuário comum." >&2
  exit 1
fi
if [ "$1" = remover ]; then
  systemctl --user disable --now estoque-componentes || true
  rm -f "$unidade"
  systemctl --user daemon-reload
  echo "Removido. Seus dados continuam em $pasta/dados."
  exit 0
fi
node=$(command -v node) || { echo "O Node.js não está instalado. Veja o LEIA-ME.txt." >&2; exit 1; }

# No systemd, % e $ têm significado próprio.
escapar() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/%/%%/g'; }
mkdir -p "$(dirname "$unidade")"
cat > "$unidade" <<FIM
[Unit]
Description=Estoque de componentes

[Service]
ExecStart="$(escapar "$node")" "$(escapar "$pasta/iniciar.mjs" | sed 's/\$/$$/g')"
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
FIM
if [ "$1" = so-gerar ]; then echo "$unidade"; exit 0; fi

systemctl --user daemon-reload
systemctl --user enable estoque-componentes
systemctl --user restart estoque-componentes
loginctl enable-linger "$(id -un)" 2>/dev/null || sudo loginctl enable-linger "$(id -un)"
sleep 2
journalctl --user -u estoque-componentes -n 12 --no-pager -o cat || true
echo "Pronto. O programa inicia junto com o aparelho."
