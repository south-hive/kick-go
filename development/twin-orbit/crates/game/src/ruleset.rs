// Generated from web/twin-orbit/game/rules-v4.json by tools/ruleset.py.
pub const VERSION: u32 = 4;
pub const LEVEL_LINES: u32 = 24;
pub const INITIAL_FALL: u32 = 38;
pub const LEVEL_STEP: u32 = 3;
pub const MINIMUM_FALL: u32 = 9;
pub const SOFT_DROP: u8 = 2;
pub const LOCK_TICKS: u8 = 18;
pub const REPEAT_DELAY: u8 = 10;
pub const REPEAT_PERIOD: u8 = 3;
pub const TOOL_LINES: u32 = 6;
pub const TOOL_TICKS: u8 = 90;
pub const SCORE_UNIT: u64 = 100;
pub const SURVIVAL_BONUS: u32 = 300;
pub const ATTACK_LINES: u8 = 2;
pub const GOAL_LINES: [u32; 3] = [20, 40, 100];
pub const GOAL_POINTS: [u32; 3] = [3000, 5000, 10000];
pub const AI_INTERVALS: [u8; 5] = [18, 12, 8, 5, 3];
pub const MAX_FLIGHT: usize = 96;
pub const FOUR_FLAG: u32 = 64;
pub const WIDTH: usize = 10;
pub const HEIGHT: usize = 20;
pub const FOUR_START: u8 = 6;
pub const BURST_FLAG: u32 = 256;
pub const BURST: u8 = 32;
pub const CAPACITY: usize = 20;
pub const SHAPES: [&[(i16, i16)]; 13] = [
    &[(0, 0), (1, 0)],
    &[(0, 0), (0, 1), (1, 1)],
    &[(0, 0), (1, 0), (2, 0)],
    &[(0, 0), (2, 0), (0, 1), (1, 1), (2, 1)],
    &[(1, 0), (0, 1), (1, 1), (2, 1), (1, 2)],
    &[(0, 0), (0, 1), (1, 1), (1, 2), (2, 2)],
    &[(0, 0), (1, 0), (2, 0), (3, 0)],
    &[(2, 0), (0, 1), (1, 1), (2, 1)],
    &[(0, 0), (1, 0), (0, 1), (1, 1)],
    &[(0, 0), (0, 1), (1, 1), (2, 1)],
    &[(1, 0), (0, 1), (1, 1), (2, 1)],
    &[(1, 0), (2, 0), (0, 1), (1, 1)],
    &[(0, 0), (1, 0), (1, 1), (2, 1)],
];
pub const EXTENTS: [(i16, i16); 13] = [
    (1, 0),
    (1, 1),
    (2, 0),
    (2, 1),
    (2, 2),
    (2, 2),
    (3, 0),
    (2, 1),
    (1, 1),
    (2, 1),
    (2, 1),
    (2, 1),
    (2, 1),
];
pub const ROTATIONS: [u8; 13] = [2, 4, 2, 4, 1, 4, 2, 4, 1, 4, 4, 2, 2];
