use orbit_game::{Config, Match, ai::Bot, state::WORDS};
use std::{
    env, fs,
    io::{self, Read, Write},
};
fn main() {
    let args: Vec<String> = env::args().collect();
    let cmd = args.get(1).map(String::as_str).unwrap_or("demo");
    if cmd == "demo" {
        let mut game = Match::demo();
        for keys in [[16, 0], [0, 16]] {
            game.step(keys);
            println!(
                "{} {:?} {:?}",
                game.tick,
                game.boards.map(|b| b.score),
                game.boards.map(|b| b.pending)
            );
        }
        return;
    }
    let mut out = io::BufWriter::new(io::stdout().lock());
    if cmd == "replay" {
        let mut data = Vec::new();
        io::stdin().read_to_end(&mut data).unwrap();
        assert!(data.len() >= 12 && data.len() % 2 == 0);
        let header = |i| u32::from_le_bytes(data[i..i + 4].try_into().unwrap());
        let version = header(0);
        assert!((2..=orbit_game::VERSION).contains(&version));
        let flags = header(8)
            | if version < 4 {
                orbit_game::LEGACY_REPLAY
            } else {
                0
            };
        let mut g = Match::new(Config::from_flags(header(4), flags));
        let mut bytes = [0; WORDS * 4];
        for k in data[12..].as_chunks::<2>().0 {
            assert_eq!(g.result, 0);
            g.step([k[0], k[1]]);
            let mut snapshot = g.snapshot();
            snapshot[0] = version;
            for (buf, w) in bytes.as_chunks_mut::<4>().0.iter_mut().zip(snapshot) {
                buf.copy_from_slice(&w.to_le_bytes());
            }
            out.write_all(&bytes[..orbit_game::state::word_count(&snapshot) * 4])
                .unwrap();
        }
        return;
    }
    let (set, folder) = match cmd {
        "record" => (orbit_game::Set::Orbit, "target/tapes"),
        "record-four" => (orbit_game::Set::Four, "target/tapes-four"),
        _ => panic!("Unknown command"),
    };
    fs::create_dir_all(folder).unwrap();
    let lo = args[2].parse::<u32>().unwrap();
    let hi = args[3].parse::<u32>().unwrap();
    for seed in lo..=hi {
        let scenario = (seed - 1) / 5;
        let level = (scenario / 4 + 1) as u8;
        let config = Config {
            seed,
            set,
            goal: 0,
            flight: 0,
            level,
            cpu: true,
            burst: false,
            battle: scenario & 2 == 0,
            tools: scenario & 1 == 0,
        };
        let mut game = Match::new(config);
        let mut bots = [Bot::new(seed ^ 0x6d2b79f5), Bot::new(seed)];
        let mut tape = Vec::new();
        for word in [orbit_game::VERSION, seed, config.flags()] {
            tape.extend_from_slice(&word.to_le_bytes());
        }
        while game.result == 0 && game.tick < 108000 {
            let keys = [
                bots[0].input(&game.boards[0], level),
                bots[1].input(&game.boards[1], level),
            ];
            tape.extend_from_slice(&keys);
            game.step(keys);
        }
        fs::write(format!("{folder}/{seed}.orb"), tape).unwrap();
        writeln!(
            out,
            "{seed},{level},{},{},{},{},{}",
            config.battle, config.tools, game.tick, game.result, game.boards[0].score
        )
        .unwrap();
        out.flush().unwrap();
    }
}
