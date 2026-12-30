#!/bin/bash
# Build in a fresh directory, leaving the game data untouched.
set -eo pipefail
prefix=${HERWIG_PREFIX:-"$HOME/Projects/Herwig/Herwig-REAL-stable-gcc-full"}
source "$prefix/bin/activate"
set -u
cards=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$cards/../../tmp/peak"
work=$(mktemp -d "$cards/../../tmp/peak/run.XXXXXX")
cd "$work"
Herwig --version
Herwig read "$cards/../campaign/diphoton.in"
Herwig run diphoton.run -N 96 -s 21083 -q
Herwig read "$cards/background.in"
Herwig run background.run -N 48 -s 21084 -q
node "$cards/select.mjs" > samples.json
echo "Generated $(pwd)/samples.json"
