// Seeded random numbers (xoshiro128**): the same seed always grows the same
// island, so a screenshot scene replays exactly.
export function createRandom(seed) {
  let a = seed >>> 0;
  let b = (seed ^ 0x9e3779b9) >>> 0;
  let c = (seed ^ 0x85ebca6b) >>> 0;
  let d = (seed ^ 0xc2b2ae35) >>> 0;
  if ((a | b | c | d) === 0) a = 1;
  function next() {
    const t = (b << 9) >>> 0;
    let r = (a * 5) >>> 0;
    r = ((r << 7) | (r >>> 25)) >>> 0;
    r = (r * 9) >>> 0;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = (d << 11) | (d >>> 21);
    return (r >>> 0) / 4294967296;
  }
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
  };
}
