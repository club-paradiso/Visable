#!/bin/sh
set -eu
cd "$(dirname "$0")"
"${CXX:-clang++-19}" --target=wasm32 -Oz -std=c++17 -nostdlib -fno-exceptions -fno-rtti \
    -Wl,--no-entry,--export=dictionary,--export=query,--export=search,--strip-all \
    -Wl,--initial-memory=196608,--max-memory=196608 -o "${1:-/tmp/visable-match.wasm}" match.cpp
