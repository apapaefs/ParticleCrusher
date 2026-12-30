#!/bin/bash
# On macOS re-enter the activation environment inside this process.
set -eo pipefail
prefix=${HERWIG_PREFIX:-"$HOME/Projects/Herwig/Herwig-REAL-stable-gcc-full"}
source "$prefix/bin/activate"
set -u
cards=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$cards/../../tmp/campaign"
work=$(mktemp -d "$cards/../../tmp/campaign/run.XXXXXX")
cd "$work"
Herwig --version
generate() {
  Herwig read -I "$cards" "$cards/$1.in"
  Herwig run "$1.run" -N "${3:-24}" -s "$2" -q
}
generate diphoton 21051
generate tevatron 21052
generate eic 21055
generate eicLow 21054
generate pileup 21056 640
node "$cards/select.mjs" > samples.json
echo "Generated $(pwd)/samples.json"
