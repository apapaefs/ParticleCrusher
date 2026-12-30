// Standalone Herwig H -> bbbar shower. Build this same bridge natively for
// parity checks.
#include "ThePEG/EventRecord/Event.h"
#include "ThePEG/EventRecord/Particle.h"
#include "ThePEG/EventRecord/StandardSelectors.h"
#include "ThePEG/Persistency/PersistentIStream.h"
#include "ThePEG/Repository/EventGenerator.h"
#include <algorithm>
#include <sstream>
#include <vector>
#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define API extern "C" EMSCRIPTEN_KEEPALIVE
#else
#define API extern "C"
#endif

namespace {
using namespace ThePEG;
EGPtr generator;
std::vector<double> rows;
std::vector<double> ends;
std::vector<int> links;
std::string message;
template <class F> int checked(F fn) {
  try {
    message.clear();
    return fn();
  } catch (Exception &ex) {
    message = ex.what();
    ex.handle();
  } catch (const std::exception &ex) {
    message = ex.what();
  } catch (...) {
    message = "Unknown exception in ThePEG";
  }
  std::cerr << message << std::endl;
  return -1;
}

void edge(tcPPtr a, tcPPtr b) {
  links.push_back(a->number());
  links.push_back(b->number());
}

int generate() {
  EventPtr e = generator->shoot();
  if (!e)
    throw std::runtime_error("End of shower stream");
  tcPVector particles;
  e->select(std::back_inserter(particles), SelectAll());
  std::sort(particles.begin(), particles.end(),
            [](tcPPtr a, tcPPtr b) { return a->number() < b->number(); });
  particles.erase(std::unique(particles.begin(), particles.end()),
                  particles.end());
  rows.clear();
  ends.clear();
  links.clear();
  for (auto p : particles) {
    const auto &m = p->momentum();
    const auto v = p->labVertex();
    const auto d = p->labDecayVertex();
    ends.insert(ends.end(), {d.x() / millimeter, d.y() / millimeter,
                             d.z() / millimeter, d.t() / millimeter});
    rows.insert(rows.end(),
                {double(p->number()), double(p->id()), m.x() / GeV, m.y() / GeV,
                 m.z() / GeV, m.e() / GeV, m.mass() / GeV, v.x() / millimeter,
                 v.y() / millimeter, v.z() / millimeter, v.t() / millimeter});
    for (auto c : p->children())
      edge(p, c);
    for (auto a : p->parents())
      edge(a, p);
    if (p->next())
      edge(p, p->next());
    if (p->previous())
      edge(p->previous(), p);
  }
  return particles.size();
}
} // namespace
API int start(const char *config, int bytes, unsigned int seed) {
  return checked([&] {
    if (generator)
      throw std::runtime_error(
          "Start each stream in a fresh WebAssembly instance");
    std::istringstream input(std::string(config, bytes));
    {
      ThePEG::PersistentIStream reader(input);
      reader >> generator;
    }
    if (!generator)
      throw std::runtime_error("Invalid Herwig run file");
    generator->setSeed(seed % 900000000u + 1);
    generator->initialize();
    return 0;
  });
}
API int cascade() { return checked(generate); }
API const double *records() { return rows.data(); }
API const double *decayVertices() { return ends.data(); }
API const int *edges() { return links.data(); }
API int edgeCount() { return links.size(); }
API const char *failure() { return message.c_str(); }
#ifndef __EMSCRIPTEN__
int main(int argc, char **argv) {
  if (argc != 4)
    return 1;
  std::ifstream in(argv[1]);
  std::string file((std::istreambuf_iterator<char>(in)), {});
  if (start(file.data(), file.size(), std::stoul(argv[2])))
    return 1;
  for (int i = 0; i < std::stoi(argv[3]); ++i) {
    int n = cascade();
    if (n < 0)
      return 1;
    std::cout << std::setprecision(17) << n << " " << edgeCount() << '\n';
    for (size_t j = 0; j < rows.size(); ++j)
      std::cout << rows[j] << (j % 11 == 10 ? '\n' : ' ');
    for (int id : links)
      std::cout << id << " ";
    std::cout << "\n";
  }
  generator->finalize();
}
#endif
