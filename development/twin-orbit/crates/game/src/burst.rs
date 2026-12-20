//! Banked lines remain solid. Only an explicit edge can cash them in.
//! A volley keeps the hole patterns in FIFO order, including during flight.
use super::*;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct Volley {
    rows: [u16; CAPACITY],
    pub len: u8,
}
impl Volley {
    pub fn push(&mut self, row: u16) {
        self.rows[self.len as usize] = row;
        self.len += 1;
    }
    pub fn rows(&self) -> &[u16] {
        &self.rows[..self.len as usize]
    }
    fn consume(&mut self, n: u8) {
        if n > 0 {
            self.rows.rotate_left(n as usize);
            self.len -= n;
            self.rows[self.len as usize..].fill(0);
        }
    }
}

impl Board {
    pub fn ready(&self) -> u8 {
        self.marks.iter().filter(|&&h| h != 0).count() as u8
    }
    // A tool contributes no power or points. Only marks left by normal locks count.
    pub(super) fn detonate(&mut self, config: Config, change: &mut Change) {
        let n = self.ready();
        if self.compact() == 0 {
            return;
        }
        self.ground = 0;
        self.event |= CLEARED;
        self.credit(n, orbit_rules::burst_points(n), config.tools);
        if n != 0 {
            let mut masks = self.marks.iter().rev().copied().filter(|&h| h != 0);
            if let Some(first) = masks.next() {
                if let Some(second) = masks.next() {
                    change.send.push(orbit_rules::echo_row10(first | second));
                    for h in masks {
                        change.send.push(orbit_rules::echo_row10(h));
                    }
                } else {
                    change.shield = true;
                }
            }
            while self.len > 0 && change.power() > 0 {
                self.pop();
                change.spend(1);
                self.blocked += 1;
                self.event |= BLOCKED;
            }
        }
        self.marks.fill(0);
    }
}
impl Change {
    fn power(&self) -> u8 {
        self.send.len + u8::from(self.shield)
    }
    fn spend(&mut self, n: u8) {
        if n > 0 {
            if self.shield {
                self.shield = false;
            } else {
                self.send.consume(n);
            }
        }
    }
}
impl Match {
    pub(super) fn intercept(&mut self, moves: &mut [Change; 2], delay: usize, active: bool) {
        // First offset the oldest approaching rows, including those due on this tick.
        for (i, m) in moves.iter_mut().enumerate() {
            for step in 0..delay {
                if m.power() == 0 {
                    break;
                }
                let slot = (self.tick as usize + step) % delay;
                let incoming = &mut self.transit[slot][1 - i];
                let n = incoming.len.min(m.power());
                incoming.consume(n);
                m.spend(n);
                self.boards[i].blocked += n;
            }
            if !active {
                m.send = Volley::default();
            }
        }
        // A one-line release can block one, but never generates an attack by itself.
        if moves[0].send.len + moves[1].send.len > 0 {
            let n = moves[0].power().min(moves[1].power());
            for (i, m) in moves.iter_mut().enumerate() {
                m.spend(n);
                self.boards[i].blocked += n;
            }
        }
        for (b, m) in self.boards.iter_mut().zip(moves) {
            if b.blocked > 0 {
                b.event |= BLOCKED;
            }
            b.sent = m.send.len;
            if let Some(row) = m.send.rows().first() {
                b.last_mask = orbit_rules::echo_row10(*row);
                b.event |= SENT;
            }
        }
    }
}
