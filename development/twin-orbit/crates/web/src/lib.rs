mod session;
use wasm_bindgen::prelude::*;
#[wasm_bindgen]
pub struct Orbit(session::Session);

#[wasm_bindgen]
impl Orbit {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32, flags: u32, demo: bool) -> Self {
        Self(session::Session::new(seed, flags, demo))
    }
    pub fn step(&mut self, a: u8, b: u8, auto: bool) -> u16 {
        self.0.advance(a, b, auto)
    }
    pub fn preview(&self, seat: u8, inputs: &[u8]) -> Vec<u32> {
        let words = self.0.preview(seat, inputs);
        words[..orbit_game::state::word_count(&words)].to_vec()
    }
    pub fn state(&self) -> Vec<u32> {
        let words = self.0.state();
        words[..orbit_game::state::word_count(&words)].to_vec()
    }
}
#[wasm_bindgen]
pub fn shape(k: u8, r: u8) -> u16 {
    session::shape(k, r)
}
#[wasm_bindgen]
pub fn echo(h: u16) -> u16 {
    orbit_rules::echo_row(h)
}
#[wasm_bindgen]
pub fn points(n: u8, t: bool) -> u32 {
    orbit_rules::points(n, t)
}
#[wasm_bindgen]
pub fn index(x: i16, y: i16) -> i16 {
    orbit_rules::index(x, y)
}
#[wasm_bindgen]
pub fn echo10(h: u16) -> u16 {
    orbit_rules::echo_row10(h)
}
#[wasm_bindgen]
pub fn index10(x: i16, y: i16) -> i16 {
    orbit_rules::index10(x, y)
}
#[wasm_bindgen]
pub fn burst_points(n: u8) -> u32 {
    orbit_rules::burst_points(n)
}
