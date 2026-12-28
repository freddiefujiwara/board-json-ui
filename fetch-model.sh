#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p models
model=models/qwen2.5-1.5b-instruct-q4_k_m.gguf
sha=6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e
url=https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf
if ! echo "$sha  $model" | sha256sum --check --status; then
  curl --fail --show-error --silent --location --max-time 300 "$url" -o "$model.part"
  echo "$sha  $model.part" | sha256sum --check
  mv "$model.part" "$model"
fi
echo "$sha  $model" | sha256sum --check
