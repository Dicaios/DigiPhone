#!/bin/bash
# Builds TamaDigi for the browser with Emscripten.
#
#   source /path/to/emsdk/emsdk_env.sh
#   bash games/tamadigi/build.sh            # writes site/tamadigi/tamadigi.{js,wasm}
#
# Compiles the upstream firmware sources and desktop-emulator stubs UNMODIFIED
# from vendor/TamaDigi; only main_web.cpp is ours.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
TD="$ROOT/vendor/TamaDigi"
EMU="$TD/tools/emu"
OUT="$ROOT/site/tamadigi"
GEN="$ROOT/build/tamadigi"

if [ ! -f "$TD/TamaDigi.ino" ]; then
  echo "vendor/TamaDigi is empty: run 'git submodule update --init'" >&2
  exit 1
fi
command -v emcc >/dev/null || { echo "emcc not found: source emsdk_env.sh first" >&2; exit 1; }

mkdir -p "$GEN" "$OUT"

# Same step as tools/emu/build.sh: the Arduino IDE generates prototypes for the
# .ino; a plain compiler does not. genproto.py writes proto.h into the current
# directory, so run it from the build directory to keep the submodule clean.
(cd "$GEN" && python3 "$EMU/genproto.py" "$TD/TamaDigi.ino")
{ echo '#include "proto.h"'; cat "$TD/TamaDigi.ino"; } > "$GEN/sketch.cpp"

em++ -std=c++17 -O2 -w \
  -I"$GEN" -I"$HERE/overlay" -I"$EMU" -I"$TD" \
  -DSPRITE_DIR='"/data/mons"' \
  "$GEN/sketch.cpp" "$EMU/wavout.cpp" "$TD/gbsynth.cpp" "$TD/pet.cpp" "$TD/i18n.cpp" \
  "$TD/party.cpp" "$TD/battle.cpp" "$TD/link.cpp" "$TD/save.cpp" "$TD/inventory.cpp" "$TD/wild.cpp" \
  "$EMU/host_impl.cpp" "$EMU/font.cpp" "$EMU/clock.cpp" "$HERE/main_web.cpp" \
  -lidbfs.js \
  -sMODULARIZE=1 -sEXPORT_NAME=createTamaDigi \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sSTACK_SIZE=1MB \
  -sEXPORTED_RUNTIME_METHODS=FS,IDBFS,HEAPU8 \
  -sEXIT_RUNTIME=0 \
  -o "$OUT/tamadigi.js"

echo "built: $OUT/tamadigi.js"
