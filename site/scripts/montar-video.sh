#!/usr/bin/env bash
# Monta o vídeo de fundo a partir dos quadros do gravar-video.mjs. Sai em site/public/midia/:
#   escritorio.webm (VP9) e escritorio.mp4 (H.264, para Safari antigo), sem áudio, em loop, e a imagem parada
#   escritorio.webp (o poster: é o que pinta primeiro na página e o que fica no celular).
# Uso: site/scripts/montar-video.sh <pasta_de_quadros>
# Escala com "neighbor" para o pixel art continuar nítido; 12 quadros por segundo combinam com a animação do prédio.
set -euo pipefail
QUADROS="${1:?pasta dos quadros}"
DESTINO="$(cd "$(dirname "$0")/.." && pwd)/public/midia"
mkdir -p "$DESTINO"
FILTRO="scale=1280:-2:flags=neighbor"  # sem tarja: o object-fit: cover da página recorta
ffmpeg -y -loglevel error -framerate 12 -i "$QUADROS/q%04d.png" -vf "$FILTRO" -an \
  -c:v libvpx-vp9 -b:v 0 -crf 38 -row-mt 1 -pix_fmt yuv420p "$DESTINO/escritorio.webm"
ffmpeg -y -loglevel error -framerate 12 -i "$QUADROS/q%04d.png" -vf "$FILTRO" -an \
  -c:v libx264 -crf 30 -preset slow -pix_fmt yuv420p -movflags +faststart "$DESTINO/escritorio.mp4"
ffmpeg -y -loglevel error -i "$QUADROS/q0000.png" -vf "$FILTRO" -c:v libwebp -quality 80 "$DESTINO/escritorio.webp"
ls -la "$DESTINO"
