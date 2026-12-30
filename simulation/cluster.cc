// Small FastJet bridge for preparing offline games. Each input group starts
// with its particle count, followed by id px py pz E for each visible particle.
#include <fastjet/ClusterSequence.hh>
#include <cmath>
#include <iostream>
#include <vector>

int main() {
  using namespace fastjet;
  ClusterSequence::set_fastjet_banner_stream(nullptr);
  JetDefinition definition(antikt_algorithm, 0.4);
  int n;
  while (std::cin >> n) {
    std::vector<PseudoJet> inputs;
    for (int i = 0; i < n; ++i) {
      double px, py, pz, e;
      int barcode;
      if (!(std::cin >> barcode >> px >> py >> pz >> e)) return 1;
      inputs.emplace_back(px, py, pz, e);
      inputs.back().set_user_index(barcode);
    }
    const ClusterSequence sequence(inputs, definition);
    for (const auto& jet : sorted_by_pt(sequence.inclusive_jets(10))) {
      if (std::abs(jet.eta()) > 2.5) continue;
      for (const auto& p : jet.constituents()) std::cout << p.user_index() << ' ';
      std::cout << '\n';
    }
    std::cout << "#\n";
  }
}
