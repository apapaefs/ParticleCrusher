"""Static browser build of the angular-ordered shower and cluster hadronisation."""
import os
import re
import subprocess
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

here = Path(__file__).resolve().parent
tools = here.parents[2] / 'tmp/wasm'
out = tools / 'full'
out.mkdir(parents=True, exist_ok=True)
os.chdir(out)
prefix = Path(os.environ.get('HERWIG_PREFIX', Path.home() / 'Projects/Herwig/Herwig-REAL-stable-gcc-full')).resolve()
gsl = tools / 'gsl-2.8'
peg = prefix / 'src/ThePEG-2.3.0'
hw = prefix / 'src/Herwig-7.3.0'
ems = Path(os.environ.get('EMSCRIPTEN', tools / 'emsdk/upstream/emscripten')).resolve()
cc = str(ems/'emcc')
cxx = str(ems/'em++')
sysroot = ems/'cache/sysroot'
def store(name, text):
    f = Path(name)
    if not f.exists() or f.read_text() != text:
        f.write_text(text)

# No dynamic libraries, terminal, process or compressed file I/O in the browser.
store('config.h', '''#define ThePEG_HAS_EXPM1 1
#define ThePEG_HAS_LOG1P 1
#define PACKAGE_STRING "ThePEG 2.3.0"
#define VERSION "2.3.0"
#define HAVE_UNISTD_H 1
#define HAVE_INLINE 1
#define HAVE_ISFINITE 1
#define HAVE_ISNAN 1
#define HAVE_ISINF 1
#define HAVE_DECL_ISINF 1
#define HAVE_DECL_ISNAN 1
#define HAVE_DECL_ISFINITE 1
''')
if not Path('boost').exists():
    Path('boost').symlink_to(os.environ.get('BOOST_HEADERS','/opt/homebrew/include/boost'))
Path('gsl').mkdir(exist_ok=True)
for path in list(gsl.glob('gsl*.h')) + list(gsl.glob('*/gsl*.h')):
    dest = Path('gsl')/path.name
    if not dest.exists() and path.is_file():
        dest.symlink_to(path)
store('prelude.h', '''#include <algorithm>
#include <functional>
#include <cstdint>
#include <cstring>
#include <limits>
#include <iterator>
#include <memory>
#include <numeric>
#include <cmath>
#include <ios>
#include <array>
#include <cassert>
#include <type_traits>
#include <utility>
#include <string>
''')
store('DynamicLoader.cc', re.sub(r'bool DynamicLoader::loadcmd\(string file\) \{.*?\n\}',
    'bool DynamicLoader::loadcmd(string) { return true; }', (peg/'Utilities/DynamicLoader.cc').read_text(),flags=re.S))
files=[]
def add(base, names):
    for pattern in names.split():
        paths = sorted(base.glob(pattern))
        if not paths:
            raise RuntimeError(pattern)
        for f in paths:
            if '__all' not in f.name and 'tests' not in f.parts and f.name not in (
                'DynamicLoader.cc', 'LHAPDF6.cc', 'FastJetFinder.cc', 'MultiEventGenerator.cc',
                'ThePEGStrategy.cc','Main.cc','SMHZPVertex.cc','SMHGGVertex.cc','SMHPPVertex.cc',
                'SMWWHHVertex.cc','SMHHHVertex.cc'):
                files.append(f)

add(hw, '''Shower/QTilde/*.cc Shower/QTilde/Base/*.cc Shower/QTilde/Kinematics/*.cc
Shower/QTilde/SplittingFunctions/*.cc Shower/QTilde/Couplings/*.cc Hadronization/*.cc
Shower/*.cc Utilities/*.cc Models/StandardModel/*.cc
MatrixElement/Lepton/MEee2Higgs2SM.cc MatrixElement/HardVertex.cc MatrixElement/HwMEBase.cc
MatrixElement/ProductionMatrixElement.cc MatrixElement/Matchbox/Matching/HardScaleProfile.cc
PDF/HwRemDecayer.cc PDF/MPIPDF.cc PDF/MinBiasPDF.cc Decay/HwDecayerBase.cc
Decay/DecayMatrixElement.cc Decay/TwoBodyDecayMatrixElement.cc PDT/StandardMatchers.cc''')
add(peg, '''Config/ThePEG.cc Utilities/*.cc Interface/*.cc Vectors/*.cc
PDT/*.cc PDF/*.cc Persistency/*.cc Handlers/*.cc Pointer/*.cc StandardModel/*.cc
Repository/*.cc EventRecord/*.cc Cuts/*.cc Analysis/FactoryBase.cc
MatrixElement/Amplitude.cc MatrixElement/*Base.cc MatrixElement/ColourLines.cc MatrixElement/Tree2toNDiagram.cc
MatrixElement/MEGroup.cc MatrixElement/BlobDiagram.cc Helicity/**/*.cc''')
files += [out/'DynamicLoader.cc']
add(gsl,'''rng/rng.c rng/default.c rng/mt.c rng/inline.c err/error.c err/stream.c err/strerror.c
randist/poisson.c randist/gamma.c randist/gausszig.c randist/binomial_tpe.c
roots/brent.c roots/convergence.c roots/fsolver.c integration/qags.c integration/qk.c
integration/qk15.c integration/qk21.c integration/workspace.c sys/infnan.c sys/fdiv.c sys/pow_int.c''')
files.append(here/'driver.cc')

common = ['-Oz','-DNDEBUG','-ffp-contract=off','-fno-strict-aliasing','-fwasm-exceptions',
          '-ffunction-sections','-fdata-sections','-I'+str(out),
          '-ffile-prefix-map='+str(prefix)+'=herwig', '-ffile-prefix-map='+str(here.parents[2])+'=pc']
flags = common + ['-std=c++17','-D_LIBCPP_ENABLE_CXX17_REMOVED_BINDERS',
                  '-D_LIBCPP_ENABLE_CXX17_REMOVED_AUTO_PTR','-D_LIBCPP_ENABLE_CXX17_REMOVED_RANDOM_SHUFFLE',
                  '-D_LIBCPP_ENABLE_CXX17_REMOVED_UNARY_BINARY_FUNCTION',
                  '-DTHEPEG_PKGLIBDIR="/"','-DTHEPEG_PKGDATADIR="/"',
                  '-I'+str(peg/'Utilities'),'-I'+str(prefix/'include'),'-include','prelude.h']
def obj(f):
    for root in (peg,hw,gsl,here,out):
        if root in f.parents:
            return Path(root.name+'-'+str(f.relative_to(root)).replace('/','-')+'.o')
def compile(f):
    source=f
    if f.name in ['SMGGGVertex.cc','SMWWWVertex.cc','ShowerEventRecord.cc','ShowerHandler.cc','QTildeShowerHandler.cc','StandardModel.cc']:
        text=f.read_text()
        if f.name.startswith('SM'):
            text=text.replace('ColourStructure::','ThePEG::Helicity::ColourStructure::')
        elif f.name=='ShowerEventRecord.cc':
            # The only hard decay is the Born colour singlet. No matching.
            text=re.sub(r'  Ptr<SubtractedME>::tptr subme;.*?\n}', '  truncatedShower_ = false;\n}',text,flags=re.S)
        elif f.name=='QTildeShowerHandler.cc':
            text=text.replace('dynamic_ptr_cast<Ptr<MEMinBias>::ptr>(_hardme)','false')
        elif f.name=='ShowerHandler.cc':
            text=re.sub(r'if\(radPhotons\)\{.*?\n      }', 'if(radPhotons) throw std::runtime_error("No QED decayer");',text,flags=re.S)
        elif f.name=='StandardModel.cc':
            # The default BSM model generator is null in this run.
            text=re.sub(r'  static Reference<StandardModel,Herwig::ModelGenerator>.*?;', '',text,flags=re.S)
            text=text.replace('>> modelGenerator_;',';\n  IBPtr unused; is >> unused; if (unused) throw std::runtime_error("BSM model not supported");')
            text=text.replace('<< modelGenerator_;','<< IBPtr();')
        if text == f.read_text():
            raise RuntimeError('Unexpected upstream source for '+f.name)
        f=out/f.name
        store(f,text)
    target = obj(source)
    if target.exists() and target.stat().st_mtime >= max(Path(p).stat().st_mtime for p in (f,'prelude.h','config.h',__file__)):
        return True
    args = [cxx,*flags,'-I'+str(peg/'Analysis/LWH')] if f.suffix=='.cc' else [cc,*common,'-I'+str(gsl),'-DRETURN_IF_NULL(x)=if (!(x)) { return; }']
    if f!=source:
        args += ['-I'+str(source.parent)]
    if f.name in ('HadronSelector.cc','AbstractSSSSVertex.cc'):
        # Upstream has unreachable base-class methods containing just assert(false).
        args += ['-UNDEBUG']
    log = target.with_suffix('.log')
    with log.open('w') as err:
        result = subprocess.run([*args,'-c',str(f),'-o',str(target)],stderr=err)
    if result.returncode:
        print('FAILED', f.name, log.read_text().split('error: ')[-1][:130],flush=True)
        return False
    return True

assert len(set(map(obj,files))) == len(files)
print('Translation units',len(files),flush=True)
if not (sysroot/'include/c++/v1').exists():
    subprocess.run([cxx,'-fwasm-exceptions','-c','-x','c++','/dev/null','-o','probe.o'],check=True)
with ThreadPoolExecutor(int(os.environ.get('JOBS', '10'))) as pool:
    status = list(pool.map(compile, files))
print('Compiled',sum(status),'of',len(files))
if not all(status):
    sys.exit(1)
subprocess.run([cxx,*common,*map(obj,files),'-sALLOW_MEMORY_GROWTH=1','-sSTACK_SIZE=4MB',
    '-sMODULARIZE=1','-sEXPORT_ES6=1','-sENVIRONMENT=worker','-sEXPORT_NAME=createShower',
    '-sWASM_ASYNC_COMPILATION=0', '-sDYNAMIC_EXECUTION=0',
    '-sEXPORTED_FUNCTIONS=_malloc,_free','-sEXPORTED_RUNTIME_METHODS=HEAPU8',
    '-sERROR_ON_UNDEFINED_SYMBOLS=1', '-Wl,--error-limit=0', '-o','shower.mjs'], check=True)
for name in ['shower.wasm','shower.mjs']:
    data=(out/name).read_bytes()
    if str(Path.home()).encode() in data:
        raise RuntimeError('Unexpected absolute paths in '+name)
    (here/name).write_bytes(data)
    print(name,len(data))
