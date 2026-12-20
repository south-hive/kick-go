"""Render the game's original piano loop. Run with Python 3 and libsndfile 1.2+ with MP3 support."""
from array import array
import ctypes as ct
from ctypes.util import find_library
from pathlib import Path
from math import sqrt

HERE = Path(__file__).resolve().parent
RATE = 44100
sf = ct.CDLL(find_library('sndfile'))


class Info(ct.Structure):
    _fields_ = [('frames', ct.c_int64), ('rate', ct.c_int), ('channels', ct.c_int),
                ('format', ct.c_int), ('sections', ct.c_int), ('seekable', ct.c_int)]


sf.sf_open.restype = ct.c_void_p
sf.sf_open.argtypes = [ct.c_char_p, ct.c_int, ct.POINTER(Info)]
sf.sf_close.argtypes = [ct.c_void_p]
for proc in (sf.sf_read_float, sf.sf_write_float):
    proc.restype = ct.c_int64
    proc.argtypes = [ct.c_void_p, ct.POINTER(ct.c_float), ct.c_int64]


def transfer(path, samples=None):
    writing = samples is not None
    # SF_FORMAT_MPEG | SF_FORMAT_MPEG_LAYER_III
    info = Info(0, RATE, 2, 0x230082) if writing else Info()
    stream = sf.sf_open(bytes(path), 0x20 if writing else 0x10, ct.byref(info))
    if not stream:
        raise OSError(f'Cannot open {path}. Check libsndfile MP3 support.')
    try:
        if not writing:
            samples = array('f', [0]) * (info.frames * info.channels)
        proc = sf.sf_write_float if writing else sf.sf_read_float
        if proc(stream, (ct.c_float * len(samples)).from_buffer(samples), len(samples)) != len(samples):
            raise OSError(f'Incomplete transfer for {path}')
    finally:
        sf.sf_close(stream)
    return samples, info


# Each character is an eighth note. Upper case raises the octave, dash ties, dot rests.
theme = [
    ('C', 'e-g.C-ed'),
    ('G/B', 'd-g-b--.'),
    ('Am', 'c-e.a-ge'),
    ('Em', 'g-e-d--.'),
    ('F', 'f-a.C-ba'),
    ('C/E', 'g-e.g--.'),
    ('Dm', 'd-f-a-C-'),
    ('G', 'b-agd-g.'),
]
refrain = [
    ('C', 'e-g.C-ed'),
    ('G/B', 'd-g-D--.'),
    ('Am', 'C-baE-C.'),
    ('Em', 'b-g-e--.'),
    ('F', 'a-C.f-ad'),
    ('C/G', 'e-g.C-ge'),
    ('G', 'd-abD-b.'),
    ('C', 'C---.ged'),
]
bridge = [
    ('Am', 'c-e-a-bC'),
    ('Em', 'b--ge-g.'),
    ('F', 'a-f-a-bC'),
    ('C', 'g---.Cba'),
    ('Dm', 'f-a.D-Ca'),
    ('Am', 'e-a.C-ba'),
    ('D7', 'd-^aD-C.'),
    ('G', 'b-agd---'),
]
bars = theme + refrain + bridge + refrain[:7] + [('C', 'C---.ge.')]
notes = dict(zip('cdef^gabCDE', [60, 62, 64, 65, 66, 67, 69, 71, 72, 74, 76]))
chords = {
    'C': (36, 52, 55, 60), 'G/B': (35, 50, 55, 59), 'Am': (33, 48, 52, 57),
    'Em': (40, 52, 55, 59), 'F': (41, 48, 53, 57), 'C/E': (40, 48, 55, 60),
    'Dm': (38, 50, 53, 57), 'G': (31, 50, 55, 59), 'C/G': (31, 52, 55, 60),
    'D7': (38, 48, 54, 57),
}
eighth = RATE // 4
mix = array('f', [0]) * (len(bars) * 8 * eighth * 2)
keys = {}


def piano_key(midi):
    if midi not in keys:
        nearest = round(midi / 3) * 3
        name = ['C', 'Ds', 'Fs', 'A'][nearest % 12 // 3] + str(nearest // 12 - 1)
        raw, info = transfer(HERE / (name + '.mp3'))
        assert info.channels == 2 and info.rate == RATE
        ratio = 2 ** ((midi - nearest) / 12)
        rms = sqrt(sum(x*x for x in raw[:12000]) / 12000)
        trim = (0.1 / rms) ** 0.75
        sound = array('f')
        for frame in range(2 * RATE):
            pos = frame * ratio
            frac = pos - int(pos)
            i = 2 * int(pos)
            for k in (i, i + 1):
                sound.append(trim * (raw[k] + frac * (raw[k + 2] - raw[k])))
        keys[midi] = sound
    return keys[midi]


def strike(midi, start, hold, strength):
    sound = piano_key(midi)
    first = round(start * eighth)
    sustain = round(hold * eighth)
    release = round(RATE * (0.23 if midi < 60 else 0.17))
    for frame in range(sustain + release):
        volume = strength
        if frame >= sustain:
            volume *= (1 - (frame - sustain) / release) ** 2
        # Wrap ringing notes from the last bar into the first.
        out = (first + frame) * 2 % len(mix)
        mix[out] += sound[2 * frame] * volume
        mix[out + 1] += sound[2 * frame + 1] * volume


def render():
    for bar, (harmony, line) in enumerate(bars):
        assert len(line) == 8
        start = 8 * bar
        root, *chord = chords[harmony]
        middle = 16 <= bar < 24
        accent = [1.0, 0.94, 1.05, 0.92][bar % 4]
        strike(root, start, 2.55, 0.51 * accent)
        strike(chord[1] - 12, start + 4, 1.7, 0.35)
        for j, pitch in enumerate(chord):
            strike(pitch, start + (1 + j if middle else 2) + j * 0.035, 1.25, 0.215)
            strike(pitch, start + 6 + j * 0.027, 1.0, 0.17)
        for j, letter in enumerate(line):
            if letter not in notes:
                continue
            length = 1
            while j + length < 8 and line[j + length] == '-':
                length += 1
            at = start + j + [0, 0.035, 0.01, 0.022][j % 4]
            velocity = accent * [0.92, 0.70, 0.81, 0.74][j % 4]
            strike(notes[letter], at, length * 0.89, velocity)
            if bar >= 24 and j % 2 == 0:
                strike(notes[letter] + 12, at + 0.025, length * 0.83, 0.27)
        if bar % 2 and bar < 24:
            strike(chord[1] + 24, start + 6.02, 0.9, 0.28)
            strike(chord[2] + 24, start + 7.04, 0.8, 0.24)
    scale = 0.60 / max(map(abs, mix))
    for i in range(len(mix)):
        mix[i] *= scale
    path = HERE.parent.parent / 'web/audio/tracks/forecast.mp3'
    transfer(path, mix)
    pcm, info = transfer(path)
    print(path.name, info.frames / info.rate, 'seconds, peak', max(map(abs, pcm)),
          'RMS', sqrt(sum(x*x for x in pcm) / len(pcm)))
    assert info.frames == RATE * 64 and max(map(abs, pcm)) < 1


if __name__ == '__main__':
    render()
