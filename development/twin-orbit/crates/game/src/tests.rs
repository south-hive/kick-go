use super::*;
fn start() -> Match {
    Match::new(Config::from_flags(1, 27))
}
fn double(b: &mut Board) {
    b.rows[18] = 1017;
    b.rows[19] = 1021;
    b.piece = Piece {
        kind: 1,
        x: 1,
        y: 0,
        rot: 1,
    };
}
fn single(b: &mut Board) {
    b.rows[19] = 1020;
    b.piece = Piece {
        kind: 0,
        x: 0,
        y: 0,
        rot: 0,
    };
}
fn lose(b: &mut Board) {
    b.rows[0] = 1;
    b.pending[0] = 1017;
    b.len = 1;
    b.piece = Piece::new(0);
}
fn mirrored(mut g: Match) -> Match {
    g.boards.swap(0, 1);
    for row in &mut g.transit {
        row.swap(0, 1);
    }
    g.bonus.swap(0, 1);
    g.result = match g.result {
        1 => 2,
        2 => 1,
        r => r,
    };
    g
}
// Exercise each transition mirrored, and independently reverse its evaluation order.
fn tick(g: &mut Match, a: u8, b: u8) {
    let mut other = mirrored(*g);
    let mut reversed = *g;
    g.step([a, b]);
    other.step([b, a]);
    reversed.ordered_step([a, b], [1, 0]);
    assert_eq!(*g, mirrored(other));
    assert_eq!(*g, reversed);
}
#[test]
fn t01() {
    let mut g = start();
    double(&mut g.boards[0]);
    tick(&mut g, HARD, 0);
    let [a, b] = g.boards;
    assert_eq!(a.rows, [0; 20]);
    assert_eq!((a.score, a.last_mask, a.lines), (400, 6, 2));
    assert_eq!((b.len, b.pending[0]), (1, 1023 ^ 6));
    let mut demo = Match::demo();
    tick(&mut demo, HARD, 0);
    assert_eq!(demo.boards[1].pending[0], 1017);
    tick(&mut demo, 0, HARD);
    assert_eq!(demo.boards[1].score, 100);
}
#[test]
fn t02() {
    let mut g = start();
    double(&mut g.boards[0]);
    single(&mut g.boards[1]);
    tick(&mut g, HARD, HARD);
    assert_eq!(g.boards[1].pending[..4], [1017, 0, 0, 0]);
    single(&mut g.boards[1]);
    tick(&mut g, 0, HARD);
    assert_eq!((g.boards[1].len, g.boards[1].score), (0, 200));
}
#[test]
fn t03() {
    let mut g = start();
    g.boards.iter_mut().for_each(double);
    tick(&mut g, HARD, HARD);
    for b in g.boards {
        assert_eq!(
            (
                b.score,
                b.pending.first_chunk::<4>().copied().unwrap(),
                b.len
            ),
            (400, [1017, 0, 0, 0], 1)
        );
    }
}
#[test]
fn t04() {
    for top in [0, 1] {
        let mut g = start();
        let a = &mut g.boards[0];
        a.rows[0] = top;
        a.pending[..4].copy_from_slice(&[1017, 510, 0, 0]);
        a.len = 2;
        tick(&mut g, HARD, 0);
        let a = g.boards[0];
        assert_eq!(
            (
                a.rows[19],
                a.pending.first_chunk::<4>().copied().unwrap(),
                a.dead
            ),
            (1017, [510, 0, 0, 0], top == 1)
        );
    }
}
#[test]
fn t05() {
    let mut g = start();
    let q = [1017, 510, 499, 1020];
    g.boards[1].pending[..4].copy_from_slice(&q);
    g.boards[1].len = 4;
    double(&mut g.boards[0]);
    tick(&mut g, HARD, 0);
    assert_eq!(
        (
            g.boards[1].pending[..4]
                .first_chunk::<4>()
                .copied()
                .unwrap(),
            g.boards[1].overflow
        ),
        (q, 1)
    );
    double(&mut g.boards[0]);
    tick(&mut g, HARD, HARD);
    assert_eq!(g.boards[1].pending[..4], [510, 499, 1020, 1017]);
    assert_eq!(g.boards[1].overflow, 1);
}
#[test]
fn t06() {
    let mut g = start();
    let b = &mut g.boards[0];
    b.owed = 1;
    b.lines = 6;
    b.rows[19] = 1007;
    b.len = 1;
    b.pending[0] = 1017;
    b.spawn();
    let mut bag = b.bag;
    let expected = bag.take();
    tick(&mut g, HARD, 0);
    let b = g.boards[0];
    assert_eq!(
        (b.lines, b.score, b.len, b.rows[19], b.pending[0]),
        (6, 0, 1, 0, 1017)
    );
    assert_eq!((b.bag, b.piece.kind), (bag, expected));
}
#[test]
fn t07() {
    let mut g = start();
    let a = &mut g.boards[0];
    a.lines = 23;
    single(a);
    assert_eq!(a.interval(), 15);
    tick(&mut g, HARD, 0);
    let [mut a, b] = g.boards;
    assert_eq!(
        (a.level(), a.interval(), a.tool.left, b.interval()),
        (2, 35, 90, 38)
    );
    a.lines = 25;
    assert_eq!(a.interval(), 34);
}
#[test]
fn t08() {
    for (score, result) in [(800, 1), (900, 3)] {
        let mut g = start();
        lose(&mut g.boards[0]);
        g.boards[0].score = 1200;
        g.boards[1].score = score;
        tick(&mut g, HARD, 0);
        assert_eq!((g.result, g.bonus), (0, [0, 300]));
        lose(&mut g.boards[1]);
        tick(&mut g, HARD, HARD);
        assert_eq!((g.result, g.bonus), (result, [0, 300]));
        let frozen = g;
        tick(&mut g, HARD, HARD);
        assert_eq!(g, frozen);
    }
}
#[test]
fn survivor_can_overtake_without_sending_to_frozen_board() {
    let mut g = start();
    lose(&mut g.boards[0]);
    g.boards[0].score = 1200;
    g.boards[1].score = 800;
    g.boards[1].receive(1017);
    tick(&mut g, HARD, 0);
    assert_eq!(g.total(1), 1100);
    let mut frozen = g.boards[0];
    frozen.event = 0;
    double(&mut g.boards[1]);
    tick(&mut g, HARD | RIGHT, HARD);
    assert_eq!(g.boards[0], frozen);
    assert_eq!(g.boards[1].event & (SENT | BLOCKED), BLOCKED);
    assert_eq!((g.result, g.total(1), g.boards[1].len), (0, 1500, 0));
    lose(&mut g.boards[1]);
    tick(&mut g, HARD, HARD);
    assert_eq!((g.result, g.bonus), (2, [0, 300]));
}
#[test]
fn t09() {
    let mut g = start();
    g.config.battle = false;
    double(&mut g.boards[0]);
    tick(&mut g, HARD, 0);
    assert_eq!(g.boards[1].len, 0);
    // An occupied spawn region eliminates a player even with attacks disabled.
    for i in 0..2 {
        let a = &mut g.boards[i];
        a.rows[0] = 0b111000;
        a.piece = Piece {
            y: 2,
            ..Piece::new(0)
        };
        tick(&mut g, HARD, HARD);
        assert!(g.boards[i].dead);
        if i == 0 {
            assert_eq!(g.result, 0);
            let r = g.boards[0].rows;
            tick(&mut g, HARD, 0);
            assert_eq!(r, g.boards[0].rows);
        }
    }
    assert_eq!((g.result, g.bonus), (1, [0, 0]));
}
#[test]
fn t10() {
    let mut g = start();
    g.boards.iter_mut().for_each(lose);
    tick(&mut g, HARD, HARD);
    assert_eq!((g.result, g.bonus), (3, [0, 0]));
}
#[test]
fn timing() {
    let mut g = start();
    g.boards[0].piece = Piece::new(0);
    for _ in 0..10 {
        tick(&mut g, RIGHT, LEFT | RIGHT);
    }
    assert_eq!((g.boards[0].piece.x, g.boards[1].piece.x), (5, 4));
    tick(&mut g, RIGHT, 0);
    assert_eq!(g.boards[0].piece.x, 6);
    g.boards[0].fall = 36;
    tick(&mut g, SOFT, 0);
    tick(&mut g, SOFT, 0);
    assert_eq!(g.boards[0].piece.y, 1);
    g.boards[0].piece.y = 19;
    for _ in 0..17 {
        tick(&mut g, 0, 0);
    }
    assert_eq!(g.boards[0].rows[19], 0);
    tick(&mut g, 0, 0);
    assert_ne!(g.boards[0].rows[19], 0);
}
#[test]
fn tools() {
    let mut g = start();
    let b = &mut g.boards[0];
    b.owed = 1;
    b.spawn();
    b.rows[0] = 16;
    tick(&mut g, HARD, 0);
    assert_eq!(g.boards[0].tool.left, 89);
    g.boards[0].rows[1] = 16;
    g.boards[0].rows[2] = 16;
    tick(&mut g, HARD | ROTATE, 0);
    assert_eq!(&g.boards[0].rows[..3], &[0, 0, 16]);
    g = start();
    g.boards[0].owed = 1;
    g.boards[0].spawn();
    for _ in 0..90 {
        tick(&mut g, 0, 0);
    }
    assert_eq!(g.boards[0].tool.left, 0);
}
#[test]
fn saturates() {
    let mut g = start();
    single(&mut g.boards[0]);
    g.boards[0].score = u64::MAX - 1;
    lose(&mut g.boards[1]);
    tick(&mut g, HARD, HARD);
    assert_eq!(g.total(0), u64::MAX);
}
#[test]
fn v4_every_clear_pattern() {
    check_compaction::<16>(511);
    check_compaction::<20>(1023);
}

fn check_compaction<const HEIGHT: usize>(full: u16) {
    for subset in 0..(1u32 << HEIGHT) {
        let mut rows = [0u16; HEIGHT];
        let mut colors = [0; HEIGHT];
        let mut keep = [0; HEIGHT];
        let mut i = subset.count_ones() as usize;
        for y in 0..HEIGHT {
            rows[y] = if subset & (1 << y) != 0 {
                full
            } else {
                let r = if subset == 0 { 0 } else { y as u16 + 1 };
                keep[i] = r;
                i += 1;
                r
            };
            colors[y] = rows[y] as u32;
        }
        let before = rows.map(u16::count_ones).iter().sum::<u32>();
        let n = compact_rows(&mut rows, &mut colors, full);
        assert_eq!(rows, keep);
        assert_eq!(colors, keep.map(u32::from));
        assert_eq!(n as u32, subset.count_ones());
        assert_eq!(
            before,
            rows.map(u16::count_ones).iter().sum::<u32>() + full.count_ones() * n as u32
        );
    }
}
#[test]
fn boundaries() {
    for h in 0..=u16::MAX {
        let expected = (0..9)
            .filter(|x| h & (1 << x) == 0)
            .map(|x| 1 << x)
            .sum::<u16>();
        assert_eq!(echo_row(h), expected);
        let wide = expected + if h & 512 == 0 { 512 } else { 0 };
        assert_eq!(orbit_rules::echo_row10(h), wide);
    }
    for n in 0..=255 {
        for t in [false, true] {
            assert_eq!(
                points(n, t),
                if n <= 16 && !t {
                    100 * (n as u32).pow(2)
                } else {
                    0
                }
            );
        }
    }
    for y in -1..=20 {
        for x in -1..=10 {
            assert_eq!(
                orbit_rules::index10(x, y),
                if (0..10).contains(&x) && (0..20).contains(&y) {
                    y * 10 + x
                } else {
                    -1
                }
            );
            assert_eq!(
                index(x, y),
                if (0..9).contains(&x) && (0..16).contains(&y) {
                    y * 9 + x
                } else {
                    -1
                }
            );
        }
    }
}

#[test]
fn bag_independent() {
    let mut g = start();
    let bag = g.boards[1].bag;
    let mut cursor = bag;
    let mut seen = 1 << g.boards[0].piece.kind;
    for _ in 1..6 {
        seen |= 1 << cursor.take();
    }
    assert_eq!(seen, 63);
    for _ in 0..4 {
        tick(&mut g, HARD, 0);
    }
    assert_eq!(bag, g.boards[1].bag);
}
#[test]
fn rotations() {
    let p = Piece {
        kind: 2,
        rot: 1,
        x: 8,
        y: 0,
    };
    let b = [0; 20];
    assert_eq!(p.rotated(&b).x, 7);
    let mut blocked = b;
    blocked[0] = 1 << 7;
    assert_eq!(p.rotated(&blocked), p);
    let mut g = start();
    g.boards[0].piece = Piece {
        kind: 1,
        x: 2,
        y: 0,
        rot: 0,
    };
    g.boards[0].rows[18] = 1017;
    g.boards[0].rows[19] = 1021;
    tick(&mut g, ROTATE | LEFT | HARD, 0);
    assert_eq!(g.boards[0].score, 400);
}
#[test]
fn commands_and_replay() {
    for (i, gap) in [18, 12, 8, 5, 3].into_iter().enumerate() {
        let mut a = start();
        let mut b = a;
        let mut bot = ai::Bot::new(7);
        let mut previous = None;
        for t in 0..900 {
            let cmd = bot.input(&a.boards[1], (i + 1) as u8);
            if cmd != 0 {
                assert_eq!(cmd.count_ones(), 1);
                if let Some(p) = previous {
                    assert_eq!(t - p, gap);
                }
                previous = Some(t);
            }
            let keys = [if t % 60 == 0 { HARD } else { 0 }, cmd];
            a.step(keys);
            b.step(keys);
            assert_eq!(a.snapshot(), b.snapshot());
            if a.result != 0 {
                break;
            }
        }
    }
}

#[test]
fn network_attacks_never_change_an_earlier_lock() {
    for delay in [36, 42, 96] {
        let flags = 27 | (delay << 16);
        let mut g = Match::new(Config::from_flags(1, flags));
        assert_eq!(g.config.flags(), flags);
        double(&mut g.boards[0]);
        tick(&mut g, HARD, 0);
        for _ in 1..delay {
            assert_eq!(g.boards[1].len, 0);
            tick(&mut g, 0, 0);
        }
        single(&mut g.boards[1]);
        tick(&mut g, 0, HARD);
        assert_eq!(g.tick, delay + 1);
        assert_eq!(g.boards[1].score, 100);
        assert_eq!(g.boards[1].pending[0], 1017);
        tick(&mut g, 0, HARD);
        assert_eq!(g.boards[1].rows[19], 1017);
        assert_eq!(g.boards[1].len, 0);
    }
}

#[test]
fn network_attacks_keep_both_directions_and_order() {
    let mut g = Match::new(Config::from_flags(1, 27 | (42 << 16)));
    for b in &mut g.boards {
        double(b);
    }
    tick(&mut g, HARD, HARD);
    double(&mut g.boards[0]);
    tick(&mut g, HARD, 0);
    for _ in 0..40 {
        tick(&mut g, 0, 0);
    }
    assert_eq!(g.boards.map(|b| b.len), [0, 0]);
    tick(&mut g, 0, 0);
    assert_eq!(g.boards.map(|b| b.len), [1, 1]);
    single(&mut g.boards[1]);
    tick(&mut g, 0, HARD);
    assert_eq!(g.boards[1].event & BLOCKED, BLOCKED);
    assert_eq!(g.boards[1].len, 1);
}

#[test]
fn score_contract_matches_ruleset() {
    for n in 0u8..=16 {
        assert_eq!(
            points(n, false) as u64,
            rules::SCORE_UNIT * u64::from(n).pow(2)
        );
    }
}

#[test]
fn four_bags_rotations_and_boundaries() {
    let mut game = Match::new(Config::from_flags(91, FOUR_FLAG | 31));
    assert_eq!(game.config.level, 3);
    assert_eq!(game.config.flags(), FOUR_FLAG | 31);
    let mut bag = game.boards[0].bag;
    let untouched = game.boards[1].bag;
    let mut seen = 1u16 << game.boards[0].piece.kind;
    for _ in 1..7 {
        seen |= 1 << bag.take();
    }
    assert_eq!(seen, 0x1fc0);
    for _ in 0..30 {
        let mut seen = 0;
        for _ in 0..7 {
            seen |= 1 << bag.take();
        }
        assert_eq!(seen, 0x1fc0);
    }
    game.step([HARD, 0]);
    assert_eq!(game.boards[1].bag, untouched);
    let empty = [0u16; 20];
    for kind in FOUR_START..FOUR_START + 7 {
        let spawned = Piece::new(kind);
        let mut p = spawned;
        for _ in 0..4 {
            assert!(p.fits(&empty));
            assert_eq!(p.mask().iter().map(|r| r.count_ones()).sum::<u32>(), 4);
            assert!(!p.moved(0, -1).fits(&empty));
            let landing = p.landed(&empty);
            assert!(!landing.moved(0, 1).fits(&empty));
            assert!(landing.cells().any(|(_, y)| y == 19));
            p = p.rotated(&empty);
        }
        assert_eq!(p, spawned);
    }
    let at_wall = Piece {
        kind: FOUR_START,
        x: 9,
        y: 16,
        rot: 1,
    };
    assert!(at_wall.fits(&empty));
    assert!(!at_wall.moved(1, 0).fits(&empty));
    assert_eq!(at_wall.rotated(&empty).x, 6);
    let mut blocked = empty;
    blocked[16] = (1 << 2) | (1 << 4);
    let middle = Piece { x: 3, ..at_wall };
    assert_eq!(middle.rotated(&blocked), middle);
}

#[test]
fn four_lines_at_right_edge_and_tenth_column_defense() {
    let mut g = Match::new(Config::from_flags(17, FOUR_FLAG | 27));
    let b = &mut g.boards[0];
    b.rows[16..20].fill(511);
    b.piece = Piece {
        kind: FOUR_START,
        x: 9,
        y: 0,
        rot: 1,
    };
    g.step([HARD, 0]);
    assert_eq!(g.boards[0].score, 1600);
    assert_eq!(g.boards[0].last_mask, 512);
    assert_eq!(g.boards[0].rows, [0; 20]);
    assert_eq!(g.boards[1].pending[..4], [511, 0, 0, 0]);
    let mut blocked = g;
    let b = &mut blocked.boards[1];
    b.rows[19] = 511;
    b.piece = Piece {
        kind: FOUR_START,
        x: 9,
        y: 0,
        rot: 1,
    };
    blocked.step([0, HARD]);
    assert_eq!(blocked.boards[1].score, 100);
    assert_eq!(blocked.boards[1].len, 0);
    assert_eq!(blocked.boards[1].rows[19], 512);
    g.step([0, HARD]);
    assert_eq!(g.boards[1].rows[19], 511);
    let snapshot = g.snapshot();
    assert_eq!(snapshot[5], 81);
    assert_eq!(snapshot[6 + 81 + 75], 511);
    assert_eq!(snapshot[6 + 81 + 80], g.boards[1].bag.order[6] as u32);
}

#[test]
fn four_tools_and_ai_levels() {
    for level in 1..=5 {
        let mut g = Match::new(Config::from_flags(16, FOUR_FLAG | 3 | (level << 3)));
        let b = &mut g.boards[0];
        b.tool = Tool {
            column: 9,
            left: 90,
            cut: false,
        };
        b.rows[19] = 511;
        g.step([HARD, 0]);
        assert_eq!(g.boards[0].rows[19], 0);
        assert_eq!(g.boards[0].score, 0);
        let mut bot = ai::Bot::new(16);
        for _ in 0..600 {
            let key = bot.input(&g.boards[0], level as u8);
            g.step([key, key]);
            assert!(g.boards[0].rows.iter().all(|r| *r <= 1023));
        }
        assert!(g.boards[0].turns > 3);
    }
}

#[test]
fn one_field_for_both_sets() {
    for set in [Set::Orbit, Set::Four] {
        let board = Board::with_set(10, set);
        assert_eq!((set.width(), set.height(), set.full()), (10, 20, 1023));
        for kind in set.first()..set.first() + set.count() {
            let p = Piece::new(kind);
            assert_eq!(p.x, (10 - rules::EXTENTS[kind as usize].0 - 1) / 2);
            let right = p
                .moved(9 - p.cells().map(|(x, _)| x).max().unwrap(), 0)
                .landed(board.field());
            assert!(right.fits(board.field()));
            assert!(!right.moved(1, 0).fits(board.field()));
            assert!(!right.moved(0, 1).fits(board.field()));
            assert!(right.cells().any(|(_, y)| y == 19));
        }
    }
}

#[test]
fn old_demo_replays_in_original_coordinates() {
    let mut g = Match::exhibition(true);
    assert_eq!(g.snapshot()[5], 72);
    tick(&mut g, HARD, 0);
    assert_eq!(g.boards[1].pending[0], 505);
    tick(&mut g, 0, HARD);
    assert_eq!(g.boards[1].score, 100);
}

fn burst_game(delay: u32) -> Match {
    Match::new(Config::from_flags(1, BURST_FLAG | 25 | (delay << 16)))
}
fn bank(b: &mut Board, n: usize) {
    for y in 20 - n..20 {
        b.rows[y] = 1023;
        b.marks[y] = 1 << (y % 10);
    }
}

#[test]
fn burst_waits_for_input_and_defends_before_countering() {
    let mut g = burst_game(0);
    double(&mut g.boards[0]);
    tick(&mut g, HARD, 0);
    let a = g.boards[0];
    assert_eq!((a.ready(), a.lines, a.score, g.boards[1].len), (2, 0, 0, 0));
    assert_eq!(a.rows[18..], [1023, 1023]);
    tick(&mut g, BURST, 0);
    assert_eq!((g.boards[0].score, g.boards[1].pending[0]), (400, 1017));
    assert_eq!(g.boards[0].piece, a.piece);
    bank(&mut g.boards[1], 4);
    tick(&mut g, 0, BURST);
    let [a, b] = g.boards;
    assert_eq!(
        (b.score, b.sent, b.blocked, b.len, a.len),
        (1600, 2, 1, 0, 2)
    );
    single(&mut g.boards[0]);
    tick(&mut g, HARD | BURST, 0);
    assert_eq!(
        (g.boards[0].blocked, g.boards[0].len, g.boards[1].len),
        (1, 0, 0)
    );
    assert_ne!(g.boards[0].event & RISEN, 0);
}
#[test]
fn burst_ceiling_twenty_and_risk() {
    for n in 0..=255 {
        assert_eq!(
            orbit_rules::burst_points(n),
            if n <= 20 {
                100 * u32::from(n).pow(2)
            } else {
                0
            }
        );
    }
    let mut g = burst_game(0);
    let a = &mut g.boards[0];
    bank(a, 19);
    a.rows[0] = 1020;
    a.piece = Piece {
        kind: 0,
        x: 0,
        y: 0,
        rot: 0,
    };
    let mut late = g;
    tick(&mut late, HARD, 0);
    assert!(late.boards[0].dead);
    tick(&mut late, BURST, 0);
    assert_eq!(late.boards[0].score, 0);
    tick(&mut g, HARD | BURST, 0);
    let [a, b] = g.boards;
    assert!(!a.dead);
    assert_eq!((a.score, a.lines, a.sent, b.len), (40000, 20, 19, 19));
    assert!(b.pending[..19].iter().all(|&x| x > 0 && x < 1023));
    let rest = b.pending[14..19].to_vec();
    bank(&mut g.boards[1], 15);
    tick(&mut g, 0, BURST);
    let b = g.boards[1];
    assert_eq!((b.blocked, b.len), (14, 5));
    assert_eq!(b.pending[..5], rest);
}
#[test]
fn burst_same_tick_and_in_flight() {
    for delay in [0, 42, 96] {
        let mut g = burst_game(delay);
        bank(&mut g.boards[0], 4);
        bank(&mut g.boards[1], 6);
        tick(&mut g, BURST, BURST);
        let [a, b] = g.boards;
        assert_eq!((a.sent, a.blocked, b.sent, b.blocked), (0, 3, 2, 3));
        assert_eq!(g.snapshot()[6 + 119], if delay > 0 { 2 } else { 0 });
        for _ in 0..delay {
            tick(&mut g, 0, 0);
        }
        assert_eq!(g.boards[0].len, 2);
    }
    let mut g = burst_game(42);
    bank(&mut g.boards[0], 8);
    bank(&mut g.boards[1], 4);
    tick(&mut g, BURST, 0);
    tick(&mut g, 0, BURST);
    assert_eq!(g.snapshot()[6 + state::BURST_STRIDE + 119], 4);
    for _ in 0..41 {
        tick(&mut g, 0, 0);
    }
    assert_eq!(g.boards[1].len, 4);
}
#[test]
fn burst_cpu_releases_on_its_action() {
    for level in 1..=5 {
        let mut g = burst_game(0);
        bank(&mut g.boards[1], 4);
        let mut bot = ai::Bot::new(15);
        assert_eq!(bot.input(&g.boards[1], level), BURST);
    }
}

#[test]
fn goals_use_normal_clears_and_finish_on_the_same_tick() {
    for (id, target) in [20, 40, 100, 3000, 5000, 10000].into_iter().enumerate() {
        let flags = 27 | ((id as u32 + 1) << 9) | (60 << 16);
        let mut g = Match::new(Config::from_flags(42, flags));
        assert_eq!(g.config.flags(), flags);
        for board in &mut g.boards {
            if id < 3 {
                board.lines = target - 1;
            } else {
                board.score = u64::from(target - 100);
            }
        }
        double(&mut g.boards[0]);
        single(&mut g.boards[1]);
        tick(&mut g, 0, 0);
        assert_eq!(g.result, 0);
        let mut tied = g;
        tick(&mut tied, HARD, HARD);
        assert_eq!(tied.result, 3);
        tick(&mut g, HARD, 0);
        assert_eq!(g.result, 1);
        let finished = g;
        g.step([0, HARD]);
        assert_eq!(g, finished);
    }
}

#[test]
fn goals_survivor_still_has_to_finish() {
    let mut g = Match::new(Config::from_flags(13, 25 | (4 << 9)));
    g.boards[1].score = 2900;
    lose(&mut g.boards[0]);
    single(&mut g.boards[1]);
    tick(&mut g, HARD, 0);
    assert_eq!((g.result, g.bonus), (0, [0, 0]));
    let mut missed = g;
    lose(&mut missed.boards[1]);
    tick(&mut missed, 0, HARD);
    assert_eq!(missed.result, 3);
    tick(&mut g, 0, HARD);
    assert_eq!(g.result, 2);
}
