#![no_std]
// Explicit comparisons keep the checked Rattle contract independent of library ranges.
#[allow(clippy::manual_range_contains)]
mod common;
pub use common::*;

pub const FULL: u16 = 511;
pub fn extract(before: &[u16; 16], mask: &[u16; 16]) -> (u8, u16) {
    extract_rows(before, mask, FULL)
}
pub fn extract_rows(before: &[u16], mask: &[u16], full: u16) -> (u8, u16) {
    let (mut n, mut holes) = (0, 0);
    for y in 0..before.len() {
        if mask[y] != 0 && before[y] | mask[y] == full {
            n += 1;
            holes |= mask[y];
        }
    }
    (n, holes)
}
/// Compact occupancy and its 3-bit colour lanes in the same stable pass.
pub fn compact(rows: &mut [u16; 16], colors: &mut [u32; 16]) -> u8 {
    compact_rows(rows, colors, FULL)
}
pub fn compact_rows(rows: &mut [u16], colors: &mut [u32], full: u16) -> u8 {
    let mut w = rows.len();
    for r in (0..rows.len()).rev() {
        if rows[r] != full {
            w -= 1;
            rows[w] = rows[r];
            colors[w] = colors[r];
        }
    }
    rows[..w].fill(0);
    colors[..w].fill(0);
    w as u8
}
