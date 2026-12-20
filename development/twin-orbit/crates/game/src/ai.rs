//! Search with the same input and gravity transitions as the live board.
//! The planner receives just the visible board and the two public previews.
use super::*;

use crate::ruleset::AI_INTERVALS as INTERVAL;
#[derive(Clone, Copy, Default)]
struct Plan {
    commands: [u8; 16],
    count: u8,
}
impl Plan {
    fn push(&mut self, c: u8) {
        self.commands[self.count as usize] = c;
        self.count += 1;
    }
}
#[derive(Clone, Copy, Default)]
pub struct Bot {
    rng: u32,
    wait: u8,
    turn: u32,
    queue: [u16; CAPACITY],
    plan: Plan,
    at: u8,
}
impl Bot {
    pub fn new(seed: u32) -> Self {
        Self {
            rng: seed ^ 0x79ce12fb,
            ..Self::default()
        }
    }
    pub fn input(&mut self, board: &Board, level: u8) -> u8 {
        if board.dead {
            return 0;
        }
        if self.wait > 0 {
            self.wait -= 1;
            return 0;
        }
        let gap = INTERVAL[level as usize - 1];
        self.wait = gap - 1;
        if board.burst
            && board.ready() > 0
            && (board.len > 0
                || board.ready() >= 2 + level / 2
                || board.rows[..6].iter().any(|&r| r != 0))
        {
            self.plan = Plan::default();
            return BURST;
        }
        if board.turns != self.turn || self.queue != board.pending || self.at >= self.plan.count {
            self.turn = board.turns;
            self.queue = board.pending;
            self.plan = choose(board, level, gap, &mut self.rng);
            self.at = 0;
        }
        let key = self.plan.commands[self.at as usize];
        self.at += 1;
        key
    }
}
fn terrain(b: &Board) -> i32 {
    let (mut high, mut prev, mut diff, mut holes, mut sum) = (0, 0, 0, 0, 0);
    let height = b.bag.set.height();
    for x in 0..b.bag.set.width() {
        let mut h: i32 = 0;
        for (y, &row) in b.rows[..height].iter().enumerate() {
            if row & (1 << x) != 0 {
                if h == 0 {
                    h = height as i32 - y as i32;
                }
            } else if h != 0 {
                holes += 1;
            }
        }
        high = high.max(h);
        sum += h;
        if x != 0 {
            diff += (h - prev).abs();
        }
        prev = h;
    }
    -holes * 40 - high * 35 - sum * 5 - diff * 35
}
#[derive(Clone, Copy, Default)]
struct Candidate {
    score: i32,
    rot: u8,
    x: i16,
    plan: Plan,
    board: Board,
    reward: i32,
}
impl Candidate {
    fn rank(&self) -> (i32, u8, i16) {
        (-self.score, self.rot, self.x)
    }
}
fn keep<const N: usize>(list: &mut [Candidate; N], n: &mut usize, c: Candidate) {
    let pos = list[..*n].partition_point(|other| other.rank() <= c.rank());
    if pos < N {
        *n = (*n + 1).min(N);
        list.copy_within(pos..*n - 1, pos + 1);
        list[pos] = c;
    }
}
const SEARCH: Config = Config {
    set: Set::Orbit,
    goal: 0,
    flight: 0,
    seed: 0,
    level: 1,
    cpu: false,
    tools: false,
    battle: true,
    burst: false,
};
fn action(b: &mut Board, plan: &mut Plan, key: u8, gap: u8) -> bool {
    plan.push(key);
    for i in 0..gap {
        if b.advance(if i == 0 { key } else { 0 }, SEARCH).spawn {
            return false;
        }
    }
    true
}
fn enumerate(base: &Board, gap: u8, mut visit: impl FnMut(Candidate)) {
    let tool = base.tool.left > 0;
    let rotations = if tool {
        2
    } else {
        rules::ROTATIONS[base.piece.kind as usize]
    };
    let mut start = *base;
    let mut initial = Plan::default();
    for rot in 0..rotations {
        if rot != 0 {
            let old = start.piece.rot;
            if !action(&mut start, &mut initial, ROTATE, gap) || (!tool && start.piece.rot == old) {
                break;
            }
        }
        for direction in [LEFT, RIGHT] {
            let mut b = start;
            let mut plan = initial;
            for distance in 0..base.bag.set.width() {
                let x = if tool { b.tool.column } else { b.piece.x };
                if (distance > 0 || direction == LEFT) && (!tool || b.aim().is_some()) {
                    let mut after = b;
                    let mut route = plan;
                    route.push(HARD);
                    let change = after.advance(HARD, SEARCH);
                    if change.spawn {
                        let bank = i32::from(after.ready().saturating_sub(b.ready()));
                        let reward = (after.score - b.score) as i32
                            + bank * 190
                            + if after.event & BLOCKED != 0 { 200 } else { 0 };
                        after.dead = change.out;
                        visit(Candidate {
                            score: if change.out {
                                -100000
                            } else {
                                terrain(&after) + reward
                            },
                            rot,
                            x,
                            plan: route,
                            board: after,
                            reward,
                        });
                    }
                }
                if !action(&mut b, &mut plan, direction, gap)
                    || x == if tool { b.tool.column } else { b.piece.x }
                {
                    break;
                }
            }
        }
    }
}
fn choose(board: &Board, level: u8, gap: u8, rng: &mut u32) -> Plan {
    let next = board.bag.preview();
    let mut visible = *board;
    visible.bag = Bag {
        set: board.bag.set,
        ..Bag::default()
    };
    visible.score = 0;
    let mut options = [Candidate::default(); 40];
    let mut n = 0;
    enumerate(&visible, gap, |c| keep(&mut options, &mut n, c));
    if n == 0 {
        return Plan {
            commands: [HARD; 16],
            count: 1,
        };
    }
    if level < 3 {
        return options[random(rng) as usize % n.min((4 - level) as usize)].plan;
    }
    if level == 3 || board.tool.left > 0 {
        return options[0].plan;
    }
    for &kind in next.iter().take((level - 3) as usize) {
        let mut layer = [Candidate::default(); 6];
        let mut count = 0;
        for root in &options[..if level == 5 { n.min(6) } else { n }] {
            let mut b = root.board;
            b.piece = Piece::spawn(kind, b.bag.set.width());
            b.fall = 0;
            b.ground = 0;
            b.held = 0;
            b.soft = 0;
            if b.dead || !b.piece.fits(b.field()) {
                continue;
            }
            // The first command for the new piece has to wait out the cooldown.
            if (1..gap).any(|_| b.advance(0, SEARCH).spawn) {
                continue;
            }
            enumerate(&b, gap, |mut c| {
                c.rot = root.rot;
                c.x = root.x;
                c.plan = root.plan;
                c.reward += root.reward;
                c.score += root.reward;
                keep(&mut layer, &mut count, c);
            });
        }
        if count == 0 {
            break;
        }
        options[..count].copy_from_slice(&layer[..count]);
        n = count;
    }
    options[0].plan
}
