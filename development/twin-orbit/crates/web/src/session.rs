use orbit_game::{Config, Match, Piece, ai::Bot, state::WORDS};

pub struct Session {
    pub game: Match,
    bot: Bot,
}
impl Session {
    pub fn new(seed: u32, flags: u32, demo: bool) -> Self {
        Self {
            game: if demo {
                let mut demo = Match::exhibition(flags & orbit_game::LEGACY_REPLAY != 0);
                demo.config.flight = Config::from_flags(seed, flags).flight;
                demo
            } else {
                Match::new(Config::from_flags(seed, flags))
            },
            bot: Bot::new(seed),
        }
    }
    pub fn advance(&mut self, a: u8, b: u8, auto: bool) -> u16 {
        if self.game.result != 0 {
            return 0;
        }
        let key = if auto && self.game.config.cpu {
            self.bot.input(&self.game.boards[1], self.game.config.level)
        } else {
            b
        };
        self.game.step([a, key]);
        a as u16 | ((key as u16) << 8)
    }
    // Predict only for display. No writes to the live match, RNG or input tape.
    pub fn preview(&self, seat: u8, inputs: &[u8]) -> [u32; WORDS] {
        let mut future = self.game;
        if seat < 2 {
            for &key in inputs.iter().take(orbit_game::MAX_FLIGHT) {
                let mut pair = [0, 0];
                pair[seat as usize] = key & 31;
                future.step(pair);
            }
        }
        future.snapshot()
    }
    pub fn state(&self) -> [u32; WORDS] {
        self.game.snapshot()
    }
}
pub fn shape(k: u8, r: u8) -> u16 {
    if k as usize >= orbit_game::SHAPES.len() { return 0; }
    let pitch = if k >= orbit_game::FOUR_START { 4 } else { 3 };
    (Piece {
        kind: k,
        x: 0,
        y: 0,
        rot: r,
    })
    .cells()
    .fold(0, |m, (x, y)| m | (1 << (pitch * y + x)))
}
