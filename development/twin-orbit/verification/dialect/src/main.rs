mod common;

fn main() {
    for h in 0..=65535u16 {
        println!("{}", common::echo_row(h));
    }
    for n in 0..=255u8 {
        println!("{}", common::points(n, false));
        println!("{}", common::points(n, true));
    }
    for y in -1i16..=16 {
        for x in -1i16..=9 {
            println!("{}", common::index(x, y));
        }
    }
    for n in 0..=255u8 {
        println!("{}", common::burst_points(n));
    }
    for h in 0..=65535u16 {
        println!("{}", common::echo_row10(h));
    }
    for y in -1i16..=20 {
        for x in -1i16..=10 {
            println!("{}", common::index10(x, y));
        }
    }
}
