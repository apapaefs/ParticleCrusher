// Particle Crusher browser adapter, December 2026. Units here are GeV and mm.
// Method bodies in the .inc files come from the user's Herwig 7.3.0 and
// ThePEG 2.3.0 sources. See build.mjs and README.md for the precise boundaries.
#pragma once
#include <ThePEG/Vectors/Lorentz5Vector.h>
#include <array>
#include <complex>
#include <cmath>

#define EXPORT(name) extern "C" __attribute__((export_name(#name)))
using std::sqrt;
using std::sin;
using std::cos;
using std::log;
using std::exp;
using std::pow;
using std::fabs;
using ThePEG::sqr;
using Axis = ThePEG::ThreeVector<double>;
using Boost = Axis;
using Momentum3 = Axis;
using Lorentz5Momentum = ThePEG::Lorentz5Vector<double>;
using Energy = double;
using Energy2 = double;
using Energy4 = double;
using InvEnergy4 = double;
using InvEnergy = double;
using InvEnergy2 = double;
namespace Constants = ThePEG::Constants;
namespace UnitRemoval { constexpr double E=1., InvE=1.; }
constexpr double ZERO = 0., GeV=1., mh = 125.25, mb = 4.18;

struct StandardRandom {
  double u[97], c, cd, cm;
  int i97, j97;
  std::array<double, 128> theNumbers;
  decltype(theNumbers)::iterator nextNumber;
  void setSeed(long);
  void fill();
  void flush() { nextNumber = theNumbers.end(); }
};
#include "random.inc"
static StandardRandom engine;
namespace UseRandom {
  double rnd() {
    if (engine.nextNumber == engine.theNumbers.end()) engine.fill();
    return *engine.nextNumber++;
  }
  double rnd(double a, double b) { return a+(b-a)*rnd(); }
}
using UseRandom::rnd;
EXPORT(seed) void seed(unsigned value) { engine.setSeed(value % 900000000u); }

#include "kinematics.inc"

// ABI for f2c's COMPLEX*16 results. The native reference uses gfortran.
using Complex = std::complex<double>;
using D = double*;
extern "C" {
  void pc_c03(Complex*,D,D,D,D,D,D) asm("c03_");
  void pc_d04(Complex*,D,D,D,D,D,D,D,D,D,D) asm("d04_");
  int formfac_(D,D,D,D,D,D, Complex*,Complex*,Complex*,Complex*,Complex*,Complex*,Complex*,Complex*,Complex*);
  extern struct { Complex A1,A2,H1,H2,Z1,Z2,AA1,AA2,HH1,HH2,AH1,AH2; } form_;
}
static Complex c03_(D a,D b,D c,D d,D e,D f) {
  Complex r;
  pc_c03(&r,a,b,c,d,e,f);
  return r;
}
static Complex d04_(D a,D b,D c,D d,D e,D f,D g,D h,D i,D j) {
  Complex r;
  pc_d04(&r,a,b,c,d,e,f,g,h,i,j);
  return r;
}

// The original iniscal pushes exactly nine integrals into its return vector.
template<class T> struct vector {
  T values[9];
  int size=0;
  void push_back(T x) {values[size++]=x;}
  T operator[](int i) const {return values[i];}
};
struct MEHiggsPair {
  double fermiConstant() const { return 1.1663787e-5; }
  // MATRIX uses alphaS only in the disabled EFT branch. The running coupling
  // for the SM event density is included in the CT14lo grid at MHH/2.
  double alphaS(double) const { return 0.; }
  double scale() const { return 0.; }
  const MEHiggsPair& SM() const {return *this;}
  static constexpr double _mh=mh, _wh=.00407, _topmass=172.5, _bottommass=mb, _Wmass=80.4;
  static constexpr unsigned _process=0, _fixedalphaS=0;
  static constexpr double _selfcoupling=1., _yh=1., _ybh=1., _alphasfixedvalue=0.;
  static constexpr double _heavyHmass=800., _heavyHwidth=1., _hhHcoupling=0., _yH=0., _ybH=0.;
  static constexpr double _EFTScale=1000., _cH=0., _c6=0., _ct1=0., _ct2=0., _cb1=0., _cb2=0., _cg1=0., _cg2=0.;
  vector<Complex> iniscal(double,double,double,double,double,double) const;
  double MATRIX(double,double,double,double,double) const;
};
#include "pair.inc"
EXPORT(matrix) double matrix(double mass, double cosine) {
  const double s = mass*mass, beta = sqrt(1.-4.*mh*mh/s);
  const double t = mh*mh-.5*s*(1.-beta*cosine), u = mh*mh-.5*s*(1.+beta*cosine);
  return MEHiggsPair().MATRIX(s, t, u, mh, mh);
}
