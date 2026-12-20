//! Stable little-endian word schema. No Rust layout, pointers or AI state cross the boundary.
use super::*;
pub const STRIDE: usize = 72;
// Keep the original 72 words stable. Extend each new board with the four
// remaining rows, their colours, and the seventh shuffled piece.
pub const FIELD_STRIDE: usize = STRIDE + 9;
pub const BURST_STRIDE: usize = FIELD_STRIDE + 20 + 16 + 4;
pub const WORDS: usize = 6 + 2 * BURST_STRIDE;
pub fn word_count(words: &[u32]) -> usize {
    6 + 2 * words[5] as usize
}
impl Match {
    pub fn snapshot(&self) -> [u32; WORDS] {
        let stride = if self.config.burst {
            BURST_STRIDE
        } else if self.config.set != Set::Legacy {
            FIELD_STRIDE
        } else {
            STRIDE
        };
        let mut words = [0; WORDS];
        words[..6].copy_from_slice(&[
            if self.config.set == Set::Legacy {
                3
            } else {
                VERSION
            },
            self.config.seed,
            self.config.flags(),
            self.tick,
            self.result as u32,
            stride as u32,
        ]);
        for (i, b) in self.boards.iter().enumerate() {
            let o = 6 + stride * i;
            let a = &mut words[o..o + stride];
            if stride == BURST_STRIDE {
                a[81..101].copy_from_slice(&b.marks.map(u32::from));
                for (dst, row) in a[101..117].iter_mut().zip(&b.pending[4..]) {
                    *dst = u32::from(*row);
                }
                a[117] = u32::from(b.sent);
                a[118] = u32::from(b.blocked);
                let flight = usize::from(self.config.flight);
                for dt in 1..=flight {
                    let n = self.transit[(self.tick as usize + dt) % flight][1 - i].len;
                    if n > 0 {
                        a[119] += u32::from(n);
                        if a[120] == 0 {
                            a[120] = dt as u32;
                        }
                    }
                }
            }
            if stride >= FIELD_STRIDE {
                a[72..76].copy_from_slice(&b.rows.map(u32::from)[16..]);
                a[76..80].copy_from_slice(&b.colors[16..]);
                a[80] = b.bag.order[6] as u32;
            }
            a[..16].copy_from_slice(&b.rows.map(u32::from)[..16]);
            a[16..32].copy_from_slice(&b.colors[..16]);
            let p = b.piece;
            let next = b.bag.preview();
            a[32..48].copy_from_slice(&[
                p.kind as u32,
                p.x as u32,
                p.y as u32,
                p.rot as u32,
                next[0] as u32,
                next[1] as u32,
                b.bag.seed,
                b.bag.pos as u32,
                b.held as u32,
                b.repeat as u32,
                b.fall as u32,
                b.soft as u32,
                b.ground as u32,
                b.len as u32,
                b.tool.column as u32,
                b.tool.cut as u32,
            ]);
            a[48..52].copy_from_slice(&b.pending.map(u32::from)[..4]);
            a[52..58].copy_from_slice(&b.bag.order.map(u32::from)[..6]);
            a[58..72].copy_from_slice(&[
                b.tool.left as u32,
                b.owed as u32,
                b.lines,
                b.score as u32,
                (b.score >> 32) as u32,
                self.bonus[i] as u32,
                b.dead as u32,
                b.turns,
                b.event as u32,
                b.last_mask as u32,
                b.overflow,
                b.invalid,
                b.interval() as u32,
                b.aim().unwrap_or(-1) as u32,
            ]);
        }
        words
    }
    /// Exhibition start, followed exclusively by recorded normal inputs.
    pub fn demo() -> Self {
        Self::exhibition(false)
    }
    pub fn exhibition(legacy: bool) -> Self {
        let mut g = Self::new(Config::from_flags(
            6,
            if legacy { 27 | LEGACY_REPLAY } else { 27 },
        ));
        let set = g.config.set;
        let base = set.height() - 4;
        let full = set.full();
        for (i, b) in g.boards.iter_mut().enumerate() {
            b.piece = if i == 0 {
                Piece {
                    kind: 1,
                    x: 1,
                    y: base as i16 - 2,
                    rot: 1,
                }
            } else {
                Piece {
                    kind: 0,
                    x: 3,
                    y: base as i16 - 4,
                    rot: 0,
                }
            };
            let rows = if i == 0 {
                [337, 441, full ^ 6, full ^ 2]
            } else {
                [0, 257, 387, full ^ 24]
            };
            for (j, row) in rows.into_iter().enumerate() {
                for x in 0..set.width() as i16 {
                    if row & (1 << x) != 0 {
                        b.paint(x, (base + j) as i16, 1 + (x as u32 + j as u32) % 6);
                    }
                }
            }
        }
        g
    }
}
