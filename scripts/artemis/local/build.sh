#!/bin/sh
set -eu
cd "$(dirname "$0")"
L=$(cd "$1" && pwd)
test -f "$L/include/llama.h"
cmake -S "$L" -B "$L/build" -G Ninja -DGGML_NATIVE=ON -DLLAMA_CURL=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_BUILD_SERVER=OFF -DCMAKE_BUILD_TYPE=Release
cmake --build "$L/build" --target llama -j "${JOBS:-4}"
g++ -std=c++17 -O3 -I"$L/include" -I"$L/ggml/include" decoder.cpp -L"$L/build/bin" -Wl,-rpath,"$L/build/bin" -lllama -lggml -lggml-base -o "$L/build/bin/waymaker-decoder"
