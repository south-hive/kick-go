// Hold the commands policy and seed range fixed. Only the field dimensions
// change between the two test builds made by tools/size-study.py.
use orbit_game::{Config, FOUR_FLAG, Match, Set, ai::Bot};

fn main() {
    let set = Set::Four;
    for seed in 1..=100 {
        let mut game = Match::new(Config::from_flags(seed, FOUR_FLAG | (3 << 3)));
        let mut bot = Bot::new(seed);
        while !game.boards[0].dead && game.tick < 108_000 {
            let key = bot.input(&game.boards[0], 3);
            game.step([key, key]);
        }
        let b = game.boards[0];
        println!(
            "{},{},{},{},{},{},{}",
            set.width(),
            set.height(),
            seed,
            game.tick,
            b.turns - 1,
            b.lines,
            b.dead
        );
    }
}
