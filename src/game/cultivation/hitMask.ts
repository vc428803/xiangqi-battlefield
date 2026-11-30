// The shader discards alpha below .38. An 8-bit texel first passes at 97,
// but picking has historically required alpha > 97. Preserve that boundary.
export function packHitMask(rgba: Uint8ClampedArray) {
  const pixels = rgba.length / 4
  const bits = new Uint8Array(Math.ceil(pixels / 8))
  for (let pixel = 0; pixel < pixels; pixel++) {
    if (rgba[pixel * 4 + 3]! > 97) {
      const byte = pixel >>> 3
      bits[byte] = bits[byte]! | (1 << (pixel & 7))
    }
  }
  return bits
}

export function containsPixel(bits: Uint8Array, pixel: number) {
  return (bits[pixel >>> 3]! & (1 << (pixel & 7))) !== 0
}
