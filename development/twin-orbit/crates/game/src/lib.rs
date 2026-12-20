#![no_std]
pub mod ai;
mod burst;
use burst::Volley;
pub use ruleset::{BURST, BURST_FLAG, CAPACITY};
pub mod state;
use orbit_rules::{compact_rows, echo_row, extract_rows, index, points};
pub const LEFT: u8 = 1;
pub const RIGHT: u8 = 2;
pub const ROTATE: u8 = 4;
pub const SOFT: u8 = 8;
pub const HARD: u8 = 16;
pub mod ruleset;
use ruleset as rules;
pub use ruleset::{FOUR_FLAG, FOUR_START, SHAPES};
pub use ruleset::{MAX_FLIGHT, VERSION};

/// Piece IDs 0..6 retain the original replay order. 6..13 are I L O J T S Z.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Set {
    #[default]
    Orbit,
    Four,
    /// Only for playback of the original 6-piece format.
    Legacy,
}
impl Set {
    pub fn width(self) -> usize {
        if self != Self::Legacy {
            rules::WIDTH
        } else {
            9
        }
    }
    pub fn height(self) -> usize {
        if self != Self::Legacy {
            rules::HEIGHT
        } else {
            16
        }
    }
    pub fn full(self) -> u16 {
        (1 << self.width()) - 1
    }
    pub fn count(self) -> u8 {
        if self == Self::Four { 7 } else { 6 }
    }
    fn first(self) -> u8 {
        if self == Self::Four { FOUR_START } else { 0 }
    }
}
pub fn random(state: &mut u32) -> u32 {
    // xorshift32 v1. Seed 0 uses a nonzero start state.
    let mut x = if *state == 0 { 0x9e3779b9 } else { *state };
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    *state = x;
    x
}
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Bag {
    pub seed: u32,
    pub order: [u8; 7],
    pub set: Set,
    pub pos: u8,
}
impl Bag {
    fn take(&mut self) -> u8 {
        let size = self.set.count();
        if self.pos == size {
            for i in 0..size {
                self.order[i as usize] = self.set.first() + i;
            }
            for i in (1..size as usize).rev() {
                let j = random(&mut self.seed) as usize % (i + 1);
                self.order.swap(i, j);
            }
            self.pos = 0;
        }
        self.pos += 1;
        self.order[self.pos as usize - 1]
    }
    pub fn preview(&self) -> [u8; 2] {
        let mut b = *self;
        [b.take(), b.take()]
    }
}
#[derive(Clone, Copy, Default, Debug, PartialEq, Eq)]
pub struct Piece {
    pub kind: u8,
    pub x: i16,
    pub y: i16,
    pub rot: u8,
}
impl Piece {
    pub fn new(kind: u8) -> Self {
        Self::spawn(kind, rules::WIDTH)
    }
    fn spawn(kind: u8, columns: usize) -> Self {
        let width = rules::EXTENTS[kind as usize].0 + 1;
        Self {
            kind,
            x: (columns as i16 - width) / 2,
            y: 0,
            rot: 0,
        }
    }
    pub fn cells(self) -> impl Iterator<Item = (i16, i16)> {
        let (w, h) = rules::EXTENTS[self.kind as usize];
        SHAPES[self.kind as usize].iter().map(move |&(x, y)| {
            let (a, b) = match self.rot % 4 {
                0 => (x, y),
                1 => (h - y, x),
                2 => (w - x, h - y),
                _ => (y, w - x),
            };
            (self.x + a, self.y + b)
        })
    }
    pub fn fits(self, rows: &[u16]) -> bool {
        self.cells().all(|(x, y)| {
            let inside = if rows.len() == 16 {
                index(x, y) >= 0
            } else {
                orbit_rules::index10(x, y) >= 0 && (y as usize) < rows.len()
            };
            inside && rows[y as usize] & (1 << x) == 0
        })
    }
    pub fn moved(self, dx: i16, dy: i16) -> Self {
        Self {
            x: self.x + dx,
            y: self.y + dy,
            ..self
        }
    }
    pub fn rotated(self, rows: &[u16]) -> Self {
        let p = Self {
            rot: (self.rot + 1) % 4,
            ..self
        };
        // Only extend the kick when the horizontal I overhangs the right wall.
        // A wider sideways search in the middle could jump across a stack.
        let wall = if self.kind == FOUR_START && p.rot % 2 == 0 {
            (rules::WIDTH as i16 - 4 - p.x).min(0)
        } else {
            0
        };
        [0, -1, 1]
            .into_iter()
            .chain((wall < -1).then_some(wall))
            .map(|dx| p.moved(dx, 0))
            .find(|q| q.fits(rows))
            .unwrap_or(self)
    }
    pub fn landed(mut self, rows: &[u16]) -> Self {
        while self.moved(0, 1).fits(rows) {
            self.y += 1;
        }
        self
    }
    pub fn mask(self) -> [u16; 20] {
        let mut m = [0; 20];
        for (x, y) in self.cells() {
            m[y as usize] |= 1 << x;
        }
        m
    }
}
#[derive(Clone, Copy, Default, Debug, PartialEq, Eq)]
pub struct Tool {
    pub column: i16,
    pub cut: bool,
    pub left: u8,
}
#[derive(Clone, Copy, Default, Debug, PartialEq, Eq)]
pub struct Board {
    pub rows: [u16; 20],
    pub colors: [u32; 20],
    pub piece: Piece,
    pub bag: Bag,
    pub tool: Tool,
    pub owed: u8,
    pub dead: bool,
    pub score: u64,
    pub lines: u32,
    pub pending: [u16; CAPACITY],
    pub burst: bool,
    pub marks: [u16; 20],
    pub sent: u8,
    pub blocked: u8,
    pub len: u8,
    pub overflow: u32,
    pub invalid: u32,
    pub held: u8,
    pub repeat: u8,
    pub fall: u8,
    pub soft: u8,
    pub ground: u8,
    pub turns: u32,
    pub event: u8,
    pub last_mask: u16,
}
pub const SENT: u8 = 1;
pub const BLOCKED: u8 = 2;
pub const RISEN: u8 = 4;
pub const USED: u8 = 8;
pub const LOCK: u8 = 16;
pub const CLEARED: u8 = 32;
pub const LOST: u8 = 64;
pub const DROPPED: u8 = 128;
#[derive(Clone, Copy, Default)]
struct Change {
    send: Volley,
    shield: bool,
    spawn: bool,
    out: bool,
}
impl Board {
    pub fn new(seed: u32) -> Self {
        Self::with_set(seed, Set::Orbit)
    }
    pub fn with_set(seed: u32, set: Set) -> Self {
        let mut b = Self {
            bag: Bag {
                seed,
                set,
                pos: set.count(),
                ..Bag::default()
            },
            ..Self::default()
        };
        b.spawn();
        b
    }
    pub fn level(&self) -> u32 {
        1 + self.lines / rules::LEVEL_LINES
    }
    pub fn interval(&self) -> u8 {
        rules::INITIAL_FALL
            .saturating_sub(
                rules::LEVEL_STEP * (self.level() - 1) + self.lines % rules::LEVEL_LINES,
            )
            .max(rules::MINIMUM_FALL) as u8
    }
    fn field(&self) -> &[u16] {
        &self.rows[..self.bag.set.height()]
    }
    fn spawn(&mut self) {
        self.turns = self.turns.saturating_add(1);
        self.fall = 0;
        self.ground = 0;
        self.soft = 0;
        if self.owed > 0 {
            self.owed -= 1;
            self.tool = Tool {
                column: ((self.bag.set.width() - 1) / 2) as i16,
                left: rules::TOOL_TICKS,
                cut: false,
            };
            self.piece = Piece::default();
        } else {
            self.tool = Tool::default();
            self.piece = Piece::spawn(self.bag.take(), self.bag.set.width());
            self.dead = !self.piece.fits(self.field());
        }
    }
    fn paint(&mut self, x: i16, y: i16, color: u32) {
        let r = y as usize;
        self.colors[r] = (self.colors[r] & !(7 << (x * 3))) | (color << (x * 3));
        if color == 0 {
            self.rows[r] &= !(1 << x)
        } else {
            self.rows[r] |= 1 << x
        }
    }
    fn compact(&mut self) -> u8 {
        let set = self.bag.set;
        let n = set.height();
        compact_rows(&mut self.rows[..n], &mut self.colors[..n], set.full())
    }
    fn obstacle(&mut self, x: i16, y: i16) {
        // A set occupancy bit with an empty colour lane is neutral in seven-colour games.
        if self.bag.set == Set::Four {
            self.rows[y as usize] |= 1 << x;
            self.colors[y as usize] &= !(7 << (x * 3));
        } else {
            self.paint(x, y, 7)
        }
    }
    pub fn aim(&self) -> Option<i16> {
        let height = self.bag.set.height();
        let top = (0..height).find(|&y| self.rows[y] & (1 << self.tool.column) != 0);
        if self.tool.cut {
            top.map(|t| t as i16)
        } else {
            top.unwrap_or(height).checked_sub(1).map(|t| t as i16)
        }
    }
    fn fire(&mut self) -> bool {
        let Some(y) = self.aim() else { return false };
        let x = self.tool.column;
        if self.tool.cut {
            self.paint(x, y, 0);
            self.marks[y as usize] = 0;
            if y + 1 < self.bag.set.height() as i16 {
                self.marks[y as usize + 1] = 0;
                self.paint(x, y + 1, 0)
            }
        } else {
            self.obstacle(x, y);
            if !self.burst {
                self.compact();
            }
        }
        self.event |= USED;
        true
    }
    fn horizontal(&mut self, keys: u8) -> i16 {
        let side = keys & (LEFT | RIGHT);
        if side == 0 || side == 3 {
            self.repeat = 0;
            self.held = 0;
            return 0;
        }
        if self.held != side {
            self.held = side;
            self.repeat = rules::REPEAT_DELAY;
        } else {
            self.repeat -= 1;
            if self.repeat > 0 {
                return 0;
            }
            self.repeat = rules::REPEAT_PERIOD;
        }
        if side == LEFT { -1 } else { 1 }
    }
    fn advance(&mut self, keys: u8, config: Config) -> Change {
        self.event = 0;
        self.sent = 0;
        self.blocked = 0;
        let mut change = Change::default();
        if self.dead {
            return change;
        }
        let rotate = keys & ROTATE != 0;
        let dx = self.horizontal(keys);
        let hard = keys & HARD != 0;
        let trigger = self.burst && keys & BURST != 0;
        if trigger && (!hard || self.tool.left > 0) {
            self.detonate(config, &mut change);
        }
        if self.tool.left > 0 {
            self.tool.cut ^= rotate;
            self.tool.column = (self.tool.column + dx).clamp(0, self.bag.set.width() as i16 - 1);
            self.tool.left -= 1;
            change.spawn = (hard && self.fire()) || self.tool.left == 0;
            return change;
        }
        let mut p = self.piece;
        if rotate {
            p = p.rotated(self.field());
        }
        if dx != 0 && p.moved(dx, 0).fits(self.field()) {
            p.x += dx;
        }
        self.soft = if keys & SOFT != 0 { self.soft + 1 } else { 0 };
        self.fall += 1;
        let down = self.fall >= self.interval() || self.soft == rules::SOFT_DROP;
        if self.fall >= self.interval() {
            self.fall = 0
        }
        if self.soft == rules::SOFT_DROP {
            self.soft = 0
        }
        if hard {
            p = p.landed(self.field());
        } else if down && p.moved(0, 1).fits(self.field()) {
            p.y += 1;
        }
        self.piece = p;
        self.ground = if p.moved(0, 1).fits(self.field()) {
            0
        } else {
            self.ground + 1
        };
        if !hard && self.ground < rules::LOCK_TICKS {
            return change;
        }
        self.event |= LOCK;
        change.spawn = true;
        let set = self.bag.set;
        let height = set.height();
        let (count, h) = extract_rows(&self.rows[..height], &p.mask()[..height], set.full());
        for (x, y) in p.cells() {
            self.paint(x, y, (p.kind - set.first()) as u32 + 1);
        }
        if self.burst {
            for (y, bits) in p.mask().into_iter().enumerate() {
                if bits != 0 && self.rows[y] == set.full() {
                    self.marks[y] = bits;
                }
            }
            // A simultaneous hard drop and release includes the newly locked cells.
            if trigger && hard {
                self.detonate(config, &mut change);
            }
            self.resolve_pending(false, &mut change);
            return change;
        }
        let removed = self.compact();
        debug_assert_eq!(count, removed);
        self.credit(count, points(count, false), config.tools);
        if config.battle && count >= rules::ATTACK_LINES {
            self.last_mask = h;
            if (1..set.full()).contains(&h) {
                change.send.push(match set {
                    Set::Legacy => echo_row(h),
                    _ => orbit_rules::echo_row10(h),
                });
                self.event |= SENT;
            } else {
                self.invalid = self.invalid.saturating_add(1);
            }
        }
        self.resolve_pending(count > 0, &mut change);
        change
    }
    fn credit(&mut self, count: u8, gain: u32, tools: bool) {
        let before = self.lines;
        self.lines = self.lines.saturating_add(count as u32);
        self.score = self.score.saturating_add(u64::from(gain));
        if count > 0 {
            self.event |= CLEARED;
        }
        if tools {
            self.owed += (self.lines / rules::TOOL_LINES - before / rules::TOOL_LINES) as u8;
        }
    }
    fn pop(&mut self) -> u16 {
        let row = self.pending[0];
        self.pending.rotate_left(1);
        self.pending[CAPACITY - 1] = 0;
        self.len -= 1;
        row
    }
    fn resolve_pending(&mut self, block: bool, change: &mut Change) {
        let set = self.bag.set;
        let height = set.height();
        if self.len > 0 {
            let row = self.pop();
            if block {
                self.event |= BLOCKED;
            } else {
                self.event |= RISEN;
                change.out = self.rows[0] != 0;
                self.rows[..height].rotate_left(1);
                self.colors[..height].rotate_left(1);
                self.marks.rotate_left(1);
                self.marks[height - 1] = 0;
                self.rows[height - 1] = row;
                self.colors[height - 1] = 0;
                if set != Set::Four {
                    for x in 0..set.width() as i16 {
                        if row & (1 << x) != 0 {
                            self.obstacle(x, (height - 1) as i16)
                        }
                    }
                }
            }
        }
    }
    fn receive(&mut self, row: u16) {
        if row == 0 {
            return;
        }
        if self.len < if self.burst { CAPACITY as u8 } else { 4 } {
            self.pending[self.len as usize] = row;
            self.len += 1;
        } else {
            self.overflow = self.overflow.saturating_add(1);
            self.event |= DROPPED;
        }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Config {
    pub set: Set,
    /// Replay bits 9..11. 0 = classic, 1..3 = lines, 4..6 = points.
    pub goal: u8,
    /// Travel time in ticks. Zero preserves instant delivery for old tapes.
    pub flight: u8,
    pub seed: u32,
    pub battle: bool,
    pub burst: bool,
    pub tools: bool,
    pub level: u8,
    pub cpu: bool,
}
/// Browser replay adapter only. Excluded from network flags and saved inputs.
pub const LEGACY_REPLAY: u32 = 128;
impl Config {
    pub fn flags(self) -> u32 {
        self.battle as u32
            + BURST_FLAG * self.burst as u32
            + 2 * self.tools as u32
            + 4 * self.cpu as u32
            + 8 * self.level as u32
            + if self.set == Set::Four { FOUR_FLAG } else { 0 }
            + ((self.goal as u32) << 9)
            + ((self.flight as u32) << 16)
    }
    pub fn from_flags(seed: u32, f: u32) -> Self {
        Self {
            seed,
            set: if f & FOUR_FLAG != 0 {
                Set::Four
            } else if f & LEGACY_REPLAY != 0 {
                Set::Legacy
            } else {
                Set::Orbit
            },
            goal: ((f >> 9) & 7) as u8,
            flight: ((f >> 16) as u8).min(MAX_FLIGHT as u8),
            battle: f & 1 != 0,
            burst: f & BURST_FLAG != 0 && f & LEGACY_REPLAY == 0,
            tools: f & 2 != 0,
            cpu: f & 4 != 0,
            level: (((f >> 3) & 7) as u8).clamp(1, 5),
        }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Match {
    /// At most one volley per seat per tick. Each slot is reused on arrival.
    transit: [[Volley; 2]; MAX_FLIGHT],
    pub config: Config,
    pub boards: [Board; 2],
    pub tick: u32,
    pub bonus: [u64; 2],
    pub result: u8, // 0 running, 1/2 winner, 3 tie
}
impl Match {
    pub fn new(config: Config) -> Self {
        Self {
            config,
            transit: [[Volley::default(); 2]; MAX_FLIGHT],
            boards: [Board {
                burst: config.burst,
                ..Board::with_set(config.seed, config.set)
            }; 2],
            tick: 0,
            bonus: [0; 2],
            result: 0,
        }
    }
    pub fn total(&self, i: usize) -> u64 {
        self.boards[i].score.saturating_add(self.bonus[i])
    }
    fn reached(&self, b: &Board) -> bool {
        match self.config.goal {
            n @ 1..=3 => b.lines >= rules::GOAL_LINES[(n - 1) as usize],
            n @ 4..=6 => b.score >= u64::from(rules::GOAL_POINTS[(n - 4) as usize]),
            _ => false,
        }
    }
    pub fn step(&mut self, keys: [u8; 2]) {
        self.ordered_step(keys, [0, 1]);
    }
    fn ordered_step(&mut self, keys: [u8; 2], order: [usize; 2]) {
        if self.result != 0 {
            return;
        }
        self.tick += 1;
        let mut changes = [Change::default(); 2];
        // Both players may still send on the first elimination tick. After that,
        // the survivor resolves only rows that have already been announced.
        let mut active = self.config;
        active.battle &= self.boards.iter().all(|b| !b.dead);
        // Each advance reads only its own board. Deliver after BOTH old queues have advanced.
        for i in order {
            changes[i] = self.boards[i].advance(keys[i], active);
        }
        let delay = usize::from(self.config.flight).min(MAX_FLIGHT);
        if self.config.burst {
            self.intercept(&mut changes, delay, active.battle);
        }
        let mut arrivals = changes.map(|change| change.send);
        if delay != 0 {
            let slot = self.tick as usize % delay;
            core::mem::swap(&mut arrivals, &mut self.transit[slot]);
        }
        // Sent on t, queued after both moves on t + delay. A lock on that
        // arrival tick can neither block nor receive the new row.
        for i in order {
            if !self.boards[1 - i].dead {
                for &row in arrivals[i].rows() {
                    self.boards[1 - i].receive(row);
                }
            }
        }
        for i in order {
            let b = &mut self.boards[i];
            if changes[i].spawn {
                if changes[i].out {
                    b.dead = true;
                } else {
                    b.spawn();
                }
                if b.dead {
                    b.event |= LOST;
                }
            }
        }
        let [a, b] = self.boards.map(|b| b.dead);
        // Evaluate both clears on the same confirmed tick, including overshoots.
        // An elimination alone cannot win a race or award points.
        if self.config.goal != 0 {
            self.result = match (self.reached(&self.boards[0]), self.reached(&self.boards[1])) {
                (true, false) => 1,
                (false, true) => 2,
                (true, true) => 3,
                (false, false) if a && b => 3,
                _ => 0,
            };
            return;
        }
        if active.battle && a != b {
            self.bonus[a as usize] = rules::SURVIVAL_BONUS as u64;
        }
        if a && b {
            self.result = match self.total(0).cmp(&self.total(1)) {
                core::cmp::Ordering::Greater => 1,
                core::cmp::Ordering::Less => 2,
                _ => 3,
            };
        }
    }
}

#[cfg(test)]
mod tests;
