#!/bin/bash
# Keep the hard processes and tune identical to the LHC samples.
set -eo pipefail
export HERWIG_PREFIX=${HERWIG_PREFIX:-"$HOME/Projects/Herwig/Herwig-REAL-stable-gcc-full"}
# Herwig's activation script appends flags to CXX. The FastJet helper
# expects a compiler executable, with flags supplied separately.
compiler=${CXX:-g++-16}
source "$HERWIG_PREFIX/bin/activate"
set -u
cards=$(cd "$(dirname "$0")" && pwd)
hp="$HERWIG_PREFIX/src/Herwig-7.3.0/Contrib/HiggsPair"
mkdir -p "$cards/../../tmp/fcc"
work=$(mktemp -d "$cards/../../tmp/fcc/run.XXXXXX")
cd "$work"
echo "Working directory $PWD"
Herwig --version
make -B -f "$hp/Makefile" VPATH="$hp" MEHiggsPair.so
generate() {
  sed 's/Energy 13600$/Energy 100000/' "$cards/../higgs/$1.in" > "$1.in"
  grep -q 'LuminosityFunction:Energy 100000$' "$1.in"
  Herwig read -L "$PWD" "$1.in"
  Herwig run -L "$PWD" "$1.run" -N 48 -s "$2" -q
}
generate ggh 21071
generate gghh 21072
CXX="$compiler" node "$cards/select.mjs" > samples.json
echo "Generated $PWD/samples.json"
