pub fn echo_row(h: u16) -> u16 {
    0x01ff ^ (h & 0x01ff)
}

pub fn points(n: u8, tool: bool) -> u32 {
    if tool || n > 16 {
        return 0;
    }
    let count = n as u32;
    100 * count * count
}

pub fn index(x: i16, y: i16) -> i16 {
    if x < 0 || x >= 9 || y < 0 || y >= 16 {
        return -1;
    }
    y * 9 + x
}

pub fn burst_points(n: u8) -> u32 {
    if n > 20 {
        return 0;
    }
    let count = n as u32;
    100 * count * count
}

pub fn echo_row10(h: u16) -> u16 {
    0x03ff ^ (h & 0x03ff)
}

pub fn index10(x: i16, y: i16) -> i16 {
    if x < 0 || x >= 10 || y < 0 || y >= 20 {
        return -1;
    }
    y * 10 + x
}
