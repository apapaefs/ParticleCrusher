#!/bin/bash
set -eo pipefail
export HERWIG_PREFIX=${HERWIG_PREFIX:-"$HOME/Projects/Herwig/Herwig-REAL-stable-gcc-full"}
source "$HERWIG_PREFIX/bin/activate"
set -u
cards=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$cards/../../tmp/trigger"
work=$(mktemp -d "$cards/../../tmp/trigger/run.XXXXXX")
cd "$work"
echo "Working directory $PWD"
Herwig --version
cp "$cards/../higgs/ggh.in" "$cards/bb.in" .
sed 's/MinKT 50\*/MinKT 40*/' "$cards/../live/dijet.in" > dijet.in
grep -q 'JetKtCut:MinKT 40' dijet.in
generate() {
  Herwig read "$1.in"
  Herwig run "$1.run" -N 48 -s "$2" -q
}
generate ggh 21081
generate dijet 21082
generate bb 21083
node "$cards/select.mjs" > samples.json
echo "Generated $PWD/samples.json"
