//! Optional standalone ABI for an offline wasm32 sysroot with only core.
//! One instance per game. No imports, shared memory or calls back into JS.
#![no_std]
#[path = "../src/session.rs"]
mod session;
use orbit_game::state::WORDS;
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}
static mut SESSION: Option<session::Session> = None;
static mut OUTPUT: [u32; WORDS] = [0; WORDS];
#[unsafe(no_mangle)]
pub extern "C" fn start(seed: u32, flags: u32, demo: bool) {
    unsafe {
        SESSION = Some(session::Session::new(seed, flags, demo));
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn step(a: u8, b: u8, auto: bool) -> u16 {
    unsafe { (*(&raw mut SESSION)).as_mut().unwrap().advance(a, b, auto) }
}
#[unsafe(no_mangle)]
pub extern "C" fn state() -> *const u32 {
    unsafe {
        OUTPUT = (*(&raw const SESSION)).as_ref().unwrap().state();
    }
    (&raw const OUTPUT).cast()
}
#[unsafe(no_mangle)]
pub extern "C" fn preview_inputs() -> *mut u8 {
    (&raw mut INPUTS).cast()
}
static mut INPUTS: [u8; orbit_game::MAX_FLIGHT] = [0; orbit_game::MAX_FLIGHT];
#[unsafe(no_mangle)]
pub extern "C" fn preview(seat: u8, count: u32) -> *const u32 {
    unsafe {
        let inputs = &*(&raw const INPUTS);
        OUTPUT = (*(&raw const SESSION))
            .as_ref()
            .unwrap()
            .preview(seat, &inputs[..inputs.len().min(count as usize)]);
    }
    (&raw const OUTPUT).cast()
}
#[unsafe(no_mangle)]
pub extern "C" fn shape(k: u8, r: u8) -> u16 {
    session::shape(k, r)
}
#[unsafe(no_mangle)]
pub extern "C" fn echo(h: u16) -> u16 {
    orbit_rules::echo_row(h)
}
#[unsafe(no_mangle)]
pub extern "C" fn points(n: u8, t: bool) -> u32 {
    orbit_rules::points(n, t)
}
#[unsafe(no_mangle)]
pub extern "C" fn index(x: i16, y: i16) -> i32 {
    orbit_rules::index(x, y) as i32
}
#[unsafe(no_mangle)]
pub extern "C" fn echo10(h: u16) -> u16 {
    orbit_rules::echo_row10(h)
}
#[unsafe(no_mangle)]
pub extern "C" fn index10(x: i16, y: i16) -> i32 {
    orbit_rules::index10(x, y) as i32
}
#[unsafe(no_mangle)]
pub extern "C" fn burst_points(n: u8) -> u32 {
    orbit_rules::burst_points(n)
}
