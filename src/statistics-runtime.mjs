import fs from 'node:fs';

// No host imports, subprocess or history files. Each counter owns its
// vocabulary and scratch memory, so another counter cannot invalidate it.
let compiled, quotaEngine;
function engine() {
  compiled ??= new WebAssembly.Module(fs.readFileSync(new URL('./statistics.wasm', import.meta.url)));
  return new WebAssembly.Instance(compiled).exports;
}

export function createTokenCounter(ranks) {
  const wasm = engine();
  const regex = new RegExp(ranks.pat_str, 'gu');
  // The pinned o200k_base table is one contiguous run starting at rank 0.
  const [marker, offset, ...pieces] = ranks.bpe_ranks.split(' ');
  if (marker !== '!' || offset !== '0' || ranks.bpe_ranks.includes('\n')) throw Error('Unexpected o200k rank format');
  const packed = Buffer.allocUnsafe(ranks.bpe_ranks.length);
  let size = 0;
  for (const piece of pieces) {
    const length = packed.write(piece, size + 1, 'base64');
    if (!length || length > 255) throw Error('Invalid o200k token');
    packed[size] = length;
    size += length + 1;
  }
  const address = wasm.bytes(size);
  new Uint8Array(wasm.memory.buffer, address, size).set(packed.subarray(0, size));
  if (wasm.vocabulary(pieces.length) !== pieces.length) throw Error('Incomplete o200k vocabulary');

  // Retain the original Unicode pre-tokenization, including literal special
  // tokens. Encode directly into linear memory without allocating per match.
  let capacity = 4096, ptr = wasm.bytes(capacity), buffer;
  return text => {
    let count = 0, match;
    regex.lastIndex = 0;
    while ((match = regex.exec(text))) {
      const piece = match[0];
      if (piece.length * 3 > capacity) {
        capacity = piece.length * 3;
        ptr = wasm.bytes(capacity);
        buffer = null;
      }
      // A Rust allocation may have grown memory and detached the old view.
      if (!buffer?.length) buffer = Buffer.from(wasm.memory.buffer, ptr, capacity);
      count += wasm.tokens(buffer.write(piece, 'utf8'));
    }
    return count;
  };
}

const reset = n => Number.isSafeInteger(n) && n > 0 && n < 8640000000000 ? n : 0;
export function normalizeCycles(snapshots, {toleranceSeconds = 60} = {}) {
  const wasm = quotaEngine ??= engine(), groups = new Map();
  const ptr = wasm.rows(snapshots.length);
  let rows = new Float64Array(wasm.memory.buffer, ptr, snapshots.length * 3);
  let group = 0;
  for (let i = 0; i < snapshots.length; i++) {
    const p = snapshots[i];
    if (!groups.has(p.scope)) groups.set(p.scope, new Map());
    const pools = groups.get(p.scope);
    if (!pools.has(p.bucket)) pools.set(p.bucket, group++);
    rows[i*3] = pools.get(p.bucket);
    rows[i*3+1] = reset(p.weeklyReset);
    rows[i*3+2] = reset(p.fiveReset);
  }
  const adjusted = wasm.normalize(Math.max(0, toleranceSeconds || 0));
  if (!adjusted) return {snapshots, adjusted};
  rows = new Float64Array(wasm.memory.buffer, ptr, snapshots.length * 3);
  return {adjusted, snapshots: snapshots.map((p, i) => {
    const weeklyReset = rows[i*3+1] || p.weeklyReset, fiveReset = rows[i*3+2] || p.fiveReset;
    if (weeklyReset === p.weeklyReset && fiveReset === p.fiveReset) return p;
    const result = {...p};
    if (weeklyReset !== p.weeklyReset) result.weeklyReset = weeklyReset;
    if (fiveReset !== p.fiveReset) result.fiveReset = fiveReset;
    return result;
  })};
}

const count = n => Number.isSafeInteger(n) && n >= 0 ? n : NaN;
// Mutates only the worker's private report rows, never stored records.
export function priceRequests(requests, book, mode) {
  const wasm = quotaEngine ??= engine(), ptr = wasm.costs(requests.length);
  const rows = new Float64Array(wasm.memory.buffer, ptr, requests.length * 8);
  for (let i = 0; i < requests.length; i++) {
    const r = requests[i], j = i * 8;
    const band = mode !== 'flat' && r.input > book.longContextAbove ? 'long' : 'short';
    const rates = Object.hasOwn(book.models, r.model) && book.models[r.model].standard?.[band];
    rows[j] = count(r.input);
    rows[j+1] = count(r.output);
    rows[j+2] = count(r.cached);
    rows[j+3] = count(r.written ?? 0);
    for (let k = 0; k < 4; k++) rows[j+4+k] = rates?.[k] ?? NaN;
  }
  wasm.price(book.unitTokens);
  for (let i = 0; i < requests.length; i++) requests[i].usd = Number.isFinite(rows[i*8]) ? rows[i*8] : null;
}
