//! Worker-local WebAssembly. No file, network or host imports.
use std::cell::RefCell;
use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};

type Ranks = HashMap<Vec<u8>, u32>;

thread_local! {
    static BYTES: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static ROWS: RefCell<Vec<[f64; 3]>> = const { RefCell::new(Vec::new()) };
    static RANKS: RefCell<Ranks> = RefCell::new(HashMap::new());
}

// JS fills the returned buffer before the next call. All subsequent reads
// use the original Vec, never a pointer supplied by the caller.
#[no_mangle]
pub extern "C" fn bytes(len: usize) -> *mut u8 {
    BYTES.with_borrow_mut(|b| {
        b.resize(len, 0);
        b.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn rows(len: usize) -> *mut [f64; 3] {
    ROWS.with_borrow_mut(|b| {
        b.resize(len, [0.; 3]);
        b.as_mut_ptr()
    })
}

// Each row has an interned (account, pool) ID and two reset times. Zero
// denotes missing data. Cluster by full span, then prefer the most common
// reset, breaking ties toward the earlier one.
#[no_mangle]
pub extern "C" fn normalize(tolerance: f64) -> usize {
    ROWS.with_borrow_mut(|rows| {
        let mut adjusted = 0;
        for column in 1..=2 {
            let mut counts = HashMap::new();
            for row in rows.iter().filter(|r| r[column] > 0.) {
                *counts
                    .entry((row[0] as u32, row[column] as u64))
                    .or_insert(0u64) += 1;
            }
            let mut keys: Vec<_> = counts.keys().copied().collect();
            keys.sort_unstable();
            let mut rest = &keys[..];
            while let Some(&(group, first)) = rest.first() {
                let len = rest
                    .iter()
                    .take_while(|&&(g, t)| g == group && (t - first) as f64 <= tolerance)
                    .count();
                let cluster = &rest[..len];
                let mut best = cluster[0];
                for &key in cluster {
                    if counts[&key] > counts[&best] {
                        best = key;
                    }
                }
                for key in cluster {
                    *counts.get_mut(key).unwrap() = best.1;
                }
                rest = &rest[len..];
            }
            for row in rows.iter_mut().filter(|r| r[column] > 0.) {
                let reset = counts[&(row[0] as u32, row[column] as u64)] as f64;
                if reset != row[column] {
                    row[column] = reset;
                    adjusted += 1;
                }
            }
        }
        adjusted
    })
}

// The bundled o200k vocabulary is packed in rank order as length + bytes.
#[no_mangle]
pub extern "C" fn vocabulary(size: usize) -> usize {
    BYTES.with_borrow(|bytes| {
        let mut ranks = Ranks::with_capacity(size);
        let mut rest = &bytes[..];
        while let Some((&len, tail)) = rest.split_first() {
            let (piece, next) = tail.split_at(len as usize);
            ranks.insert(piece.to_vec(), ranks.len() as u32);
            rest = next;
        }
        let count = ranks.len();
        RANKS.set(ranks);
        count
    })
}

fn count_piece(piece: &[u8], ranks: &Ranks) -> usize {
    let n = piece.len();
    if n <= 1 {
        return n;
    }
    if ranks.contains_key(piece) {
        return 1;
    }
    // Live boundaries form a doubly linked list. Rank then byte offset
    // gives the same leftmost merge as a full rescan. Only the two
    // neighboring pairs can become newly eligible after each merge.
    let mut next: Vec<_> = (1..=n).collect();
    let mut prev: Vec<_> = (0..n).map(|i| i.saturating_sub(1)).collect();
    let mut heap = BinaryHeap::new();
    let enqueue = |heap: &mut BinaryHeap<_>, next: &[usize], i: usize| {
        let mid = next[i];
        if mid < n {
            let end = next[mid];
            if let Some(&rank) = ranks.get(&piece[i..end]) {
                heap.push(Reverse((rank, i, mid, end)));
            }
        }
    };
    for i in 0..n - 1 {
        enqueue(&mut heap, &next, i);
    }
    let mut count = n;
    while let Some(Reverse((_, i, mid, end))) = heap.pop() {
        if next[i] != mid || next[mid] != end {
            continue;
        }
        count -= 1;
        next[i] = end;
        next[mid] = n; // invalidate stale pairs starting at mid
        if end < n {
            prev[end] = i;
        }
        if i > 0 {
            enqueue(&mut heap, &next, prev[i]);
        }
        enqueue(&mut heap, &next, i);
    }
    count
}

#[no_mangle]
pub extern "C" fn tokens(len: usize) -> usize {
    BYTES.with_borrow(|bytes| RANKS.with_borrow(|ranks| count_piece(&bytes[..len], ranks)))
}

// Four usage counts followed by the four standard rates selected for the
// model and context band. Return USD in the first slot, NaN for unknowns.
thread_local! {
    static COSTS: RefCell<Vec<[f64; 8]>> = const { RefCell::new(Vec::new()) };
}

#[no_mangle]
pub extern "C" fn costs(len: usize) -> *mut [f64; 8] {
    COSTS.with_borrow_mut(|rows| {
        rows.resize(len, [0.; 8]);
        rows.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn price(unit: f64) {
    COSTS.with_borrow_mut(|rows| {
        for row in rows.iter_mut() {
            let [input, output, cached, written, ordinary, read, write, out] = *row;
            let uncached = input - cached;
            // Zero writes means estimate all uncached input as newly written.
            let writes = if written == 0. { uncached } else { written };
            row[0] = if cached > input || writes > uncached {
                f64::NAN
            } else {
                (uncached - writes) * ordinary / unit
                    + cached * read / unit
                    + writes * write / unit
                    + output * out / unit
            };
        }
    });
}
