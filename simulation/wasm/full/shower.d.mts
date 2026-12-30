// The generated Emscripten entry point is instantiated with in-memory bytes only.
export interface Shower {
  HEAPU8: Uint8Array
  _malloc(size: number): number
  _free(address: number): void
  _start(config: number, length: number, seed: number): number
  _cascade(): number
  _records(): number
  _edges(): number
  _edgeCount(): number
  _decayVertices(): number
  _failure(): number
}
export default function createShower(options: { wasmBinary: Uint8Array }): Promise<Shower>
