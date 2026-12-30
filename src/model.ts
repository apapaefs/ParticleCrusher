/** Common interchange units: momenta, energies and masses in GeV (c = 1).
 * Vertex positions and ct in mm. The beam axis is z. */
export interface Particle {
  id: number
  pid: number
  status: number
  px: number
  py: number
  pz: number
  e: number
  mass: number
  vertex: number
  endVertex?: number
}

export interface Vertex {
  id: number
  x: number
  y: number
  z: number
  ct: number
  incoming: number[]
  status: number
}

export interface EventRecord {
  number: number
  particles: Particle[]
  vertices: Vertex[]
  weights: number[]
  raw?: string
  label?: string
}
