#!/bin/sh
set -eu
mkdir -p models
file=models/loona.gguf
hash=3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597
if test -f "$file" && echo "$hash  $file" | sha256sum -c -; then exit 0; fi
curl -fsSL --retry 2 https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf -o "$file.part"
echo "$hash  $file.part" | sha256sum -c -
mv "$file.part" "$file"
