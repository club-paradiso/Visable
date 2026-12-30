#!/bin/bash
set -euo pipefail
D=scripts/artemis/local/holdout-b
L="$RUNNER_TEMP/llama"
REV=ca717f3052fc52acb9c0849df901ced6dab34150
case "$ROLE" in
 artemis) url=https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/resolve/4b4a2c1d584be7264f87aac328a1bc739ce81b6c/gemma-4-E4B_q4_0-it.gguf ;;
 athena) url=https://huggingface.co/google/gemma-4-12B-it-qat-q4_0-gguf/resolve/29d097773436b69ff9feafd636ab4cf873786537/gemma-4-12b-it-qat-q4_0.gguf ;;
 *) exit 2 ;;
esac
sha256sum "$D/"* scripts/artemis/local/{runtime.py,decoder.cpp} assets/js/artemis*.js
df -h .
free -h
cp "$D/questions.json" "$RUNNER_TEMP/"
sha256sum -c "$D/code.sha256"
mkdir -p "$L"
git -C "$L" init -q
git -C "$L" fetch --depth 1 https://github.com/ggml-org/llama.cpp.git "$REV"
git -C "$L" checkout --detach FETCH_HEAD
test "$(git -C "$L" rev-parse HEAD)" = "$REV"
curl -fsSL --retry 2 --output "$RUNNER_TEMP/model.gguf" "$url" &
download=$!
if ! JOBS=3 sh scripts/artemis/local/build.sh "$L" >"$RUNNER_TEMP/build.log" 2>&1; then tail -60 "$RUNNER_TEMP/build.log"; exit 1; fi
wait "$download"
export PYTHONPATH="$PWD/scripts/artemis/local"
if ! python3 -u "$D/run.py" "$ROLE" "$L/build/bin/waymaker-decoder" "$RUNNER_TEMP" 2>"$RUNNER_TEMP/infer.log"; then tail -30 "$RUNNER_TEMP/infer.log"; exit 1; fi
sha256sum "$L/build/bin/waymaker-decoder"
