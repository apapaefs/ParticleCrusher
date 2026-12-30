"""Build the portable ThePEG configuration with a local Herwig 7.3.0 install."""

import argparse
from collections import defaultdict
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
PREFIX = Path(os.environ.get(
    "HERWIG_PREFIX", Path.home() / "Projects/Herwig/Herwig-REAL-stable-gcc-full"
)).resolve()
DEFAULTS = PREFIX / "share/Herwig/defaults"


def herwig(*args):
    return subprocess.run(
        ["/bin/bash", "-c", 'source "$1/bin/activate" >/dev/null && shift && exec Herwig "$@"',
         "_", PREFIX, *args], stdout=subprocess.PIPE, text=True, check=True
    ).stdout


def read_card(name, body):
    path = Path(name + ".in")
    path.write_text(body)
    return herwig("read", path).splitlines()


def key(tag):
    parent, daughters = tag.rstrip(";").split("->")
    return parent, tuple(sorted(daughters.split(",")))


def compact_table():
    paths = read_card("list", "ls /Herwig/Particles ThePEG::ParticleData\n")
    fields = ("NominalMass", "Stable", "Charge", "Colour")
    values = read_card("properties", "".join(
        f"get {path}:{field}\n" for path in paths for field in fields
    ))
    if len(values) != len(paths) * len(fields):
        raise ValueError("Unexpected particle data output")
    mass, charge, coloured, unstable = {}, {}, set(), set()
    for path, m, stable, q, colour in zip(
            paths, *(values[n::len(fields)] for n in range(len(fields)))):
        particle = path.split("/")[-1]
        mass[particle] = float(m)
        charge[particle] = int(q.split()[0])
        if not stable.startswith("1 "):
            unstable.add(particle)
        if not colour.startswith("0 "):
            coloured.add(particle)

    # Clear all installed decay links, including EvtGen and partonic modes.
    # ThePEG's erase also removes a conjugate, and ignores an empty vector.
    commands = ["cd /Herwig/Particles"]
    existing = {}
    for line in read_card("modes", "".join(f"get {p}:DecayModes\n" for p in paths)):
        if not line:
            continue
        if not line.startswith("/Herwig/Particles/"):
            raise ValueError(f"Unknown decay listing {line}")
        for path in line.split(", "):
            parent, tag = path.split("/")[-2:]
            commands.append(f"erase {parent}:DecayModes[0]")
            if "[" not in tag:
                existing[key(tag)] = path
    for path in paths:
        commands += [f"set {path}:Mass_generator NULL", f"set {path}:Width_generator NULL"]

    # Reuse nominal branching weights among allowed, explicit final states.
    # The strong/weak decay matrix elements and running widths are omitted.
    sources = ("lepton_decays", "meson_decays", "baryon_decays", "HerwigBDecays")
    modes = defaultdict(dict)
    for source in sources:
        for line in (DEFAULTS / (source + ".in")).read_text().splitlines():
            if not line.startswith("decaymode ") or "[" in line or "=" in line:
                continue
            _, tag, weight, switch, *_ = line.split()
            if switch != "1" or float(weight) <= 0 or tag.count("->") != 1:
                continue
            parent, children = key(tag)
            if parent not in unstable or not all(c in mass and c not in coloured for c in children):
                continue
            # The neutral kaon mass eigenstates use a one-to-one relabelling.
            if parent in ("K0", "Kbar0"):
                if children not in (("K_L0",), ("K_S0",)):
                    continue
            elif not 2 <= len(children) <= 4 or sum(mass[c] for c in children) >= mass[parent] - 1e-6:
                continue
            if sum(charge[c] for c in children) != charge[parent]:
                raise ValueError(f"Charge mismatch in {tag}")
            modes[parent][children] = (tag, float(weight))

    commands.extend([
        "create ThePEG::FlatDecayer /Herwig/Decays/ParticleCrusher",
        "create ThePEG::DecayHandler /Herwig/Decays/Cascade",
        "set /Herwig/EventHandlers/EventHandler:DecayHandler /Herwig/Decays/Cascade",
    ])
    for parent, options in modes.items():
        limit = 48 if parent.startswith(("B", "D")) else 8
        selected = sorted(options.values(), key=lambda item: -item[1])[:limit]
        total = sum(weight for _, weight in selected)
        for tag, weight in selected:
            # Reconnect an existing mode before changing its decayer. Creating
            # an already registered name with no particle link would fail.
            if key(tag) in existing:
                commands.append(f"insert {parent}:DecayModes[0] {existing[key(tag)]}")
            commands.append(f"decaymode {tag} {weight/total:.12g} 1 /Herwig/Decays/ParticleCrusher")
        commands.append(f"set {parent}:Stable Unstable")
    if len(modes) != 464:
        raise ValueError(f"Different decay defaults. Expected 464 species, got {len(modes)}")
    return "\n".join(commands) + "\n"


def portable_run():
    lines = Path("scalar.run").read_text().splitlines()
    if lines[:3] != ["ThePEG version 1 Database", "0", "3"]:
        raise ValueError("Unexpected ThePEG persistence version")
    # Two vector<string> fields store native dynamic library search paths.
    for _ in range(2):
        del lines[3:4 + int(lines[3])]
    lines[3:3] = ["0", "0"]
    # The last EventGenerator field stores the data directories.
    if lines[-6:-4] != ["4", "."] or lines[-1] != "}":
        raise ValueError("Unexpected native data directory list")
    lines[-6:-1] = ["1", "."]
    data = "\n".join(lines) + "\n"
    if re.search(r"^/(?!Herwig/)|/Users/|/home/|/opt/|Matchbox|matchbox|LHAPDF|EvtGen", data, re.M):
        raise ValueError("Nonportable data or unwanted plugin in run file")
    for name in ("MEee2Higgs2SM", "QTildeShowerHandler", "ClusterHadronizationHandler",
                 "ClusterFissioner", "HwppSelector", "FlatDecayer"):
        if f"::{name}\n" not in data:
            raise ValueError(f"Missing required class {name}")
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="test the native configuration without replacing it")
    args = parser.parse_args()
    with TemporaryDirectory(prefix="scalar-") as directory:
        os.chdir(directory)
        Path("compact.in").write_text(compact_table())
        card = (HERE / "scalar.in").read_text()
        read_card("prepare", card)
        data = portable_run()
        Path("portable.run").write_text(data)
        herwig("run", "portable.run", "-N", "7", "--seed=14567")
        if args.check:
            # Add only an analysis hook to inspect the event history.
            analysis = """read snippets/HepMC.in
set /Herwig/Analysis/HepMC:Format GenEventHepMC3
set /Herwig/Analysis/HepMC:Filename native.hepmc
"""
            read_card("check", card.replace("saverun scalar", analysis + "saverun check"))
            herwig("run", "check.run", "-N", "1000", "--seed=14567")
            subprocess.run(["node", HERE / "verify.mjs"], check=True)
            print("Byte-identical to embedded input:", data == (HERE / "scalar.run").read_text())
        else:
            (HERE / "scalar.run").write_text(data)
            print(f"Wrote {len(data)} bytes to {HERE / 'scalar.run'}")


if __name__ == "__main__":
    main()
