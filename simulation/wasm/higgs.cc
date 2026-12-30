// Hard gg -> H and gg -> HH sampler. Each outgoing Higgs is decayed by
// the independent QCD shower and cluster module in full/driver.cc.
#include "herwig.h"
#include "luminosity.h"

namespace {
using P = Lorentz5Momentum;
struct Row {
  double px, py, pz, e, mass;
};
Row buffer[4];
Row components(const P &p) { return {p.x(), p.y(), p.z(), p.e(), p.mass()}; }

double rapidity() {
  double r = 2. * rnd() - 1., u = fabs(r);
  int i = 0;
  while (i + 1 < Y_BINS && Y_CDF[i + 1] < u)
    ++i;
  const double frac = (u - Y_CDF[i]) / (Y_CDF[i + 1] - Y_CDF[i]);
  return (r < 0. ? -1. : 1.) * Y_MAX * (i + frac) / Y_BINS;
}
double luminosity(double u, double v) {
  double x = u * M_BINS, y = v * V_BINS;
  int i = int(x), j = int(y);
  x -= i;
  y -= j;
  return (1. - x) * ((1. - y) * GG[i][j] + y * GG[i][j + 1]) +
         x * ((1. - y) * GG[i + 1][j] + y * GG[i + 1][j + 1]);
}

// Draw in log M, |cos theta*| and y/log(sqrt(s)/M). The parton luminosity
// uses x*g, so d(tau)/tau = 2 d(log M). Overall constants cancel here.
// A failed envelope is a hard error, never a clipped event weight.
bool pairPoint(double &mass, double &y, double &c) {
  constexpr double maxWeight = 0.00015;
  for (int attempt = 0; attempt < 1024; ++attempt) {
    const double u = rnd(), v = rnd();
    mass = 2. * mh * pow(MAX_MASS / (2. * mh), u);
    const double ymax = log(13600. / mass);
    const double beta = sqrt(1. - sqr(2. * mh / mass));
    c = (1. - 2.e-8) * rnd() + 1.e-8;
    const double w =
        luminosity(u, v) * ymax * beta * matrix(mass, c) / sqr(mass);
    if (!(w >= 0. && w <= maxWeight))
      return false;
    if (w > rnd() * maxWeight) {
      y = (rnd() < .5 ? -1. : 1.) * v * ymax;
      return true;
    }
  }
  return false;
}

} // namespace

EXPORT(particles) const Row *particles() { return buffer; }

EXPORT(shoot) int shoot(int pair) {
  double mass = mh, y = 0., c = 0.;
  if (pair) {
    if (!pairPoint(mass, y, c))
      return -1;
  } else
    y = rapidity();
  const double e1 = .5 * mass * exp(y), e2 = .5 * mass * exp(-y);
  buffer[0] = {0., 0., e1, e1, 0.};
  buffer[1] = {0., 0., -e2, e2, 0.};
  P total(0., 0., e1 - e2, e1 + e2, mass);
  if (!pair) {
    buffer[2] = components(total);
    return 3;
  }
  P h1, h2;
  if (!Kinematics::twoBodyDecay(total, mh, mh, c, Constants::twopi * rnd(), h1,
                                h2))
    return -2;
  buffer[2] = components(h1);
  buffer[3] = components(h2);
  return 4;
}
