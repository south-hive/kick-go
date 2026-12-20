from ctypes import CDLL,c_void_p,c_int,c_char_p,c_ubyte,POINTER,c_short,byref
import wave
from pathlib import Path
lib=CDLL('libmp3lame.so.0')
lib.lame_init.restype=c_void_p
def invoke(fn,ctx,*args):
    ret=getattr(lib,'lame_'+fn)(ctx,*args)
    if ret<0: raise RuntimeError((fn,ret))
    return ret
for name in ('coast','night'):
    ctx=c_void_p(lib.lame_init())
    with wave.open(name+'.wav','rb') as src:
        invoke('set_in_samplerate',ctx,src.getframerate())
        invoke('set_num_channels',ctx,2)
        invoke('set_brate',ctx,192)
        invoke('set_quality',ctx,2)
        invoke('init_params',ctx)
        out=bytearray()
        buf=(c_ubyte*32768)()
        while data:=src.readframes(8192):
            pcm=(c_short*(len(data)//2)).from_buffer_copy(data)
            n=invoke('encode_buffer_interleaved',ctx,pcm,len(data)//4,buf,len(buf))
            out+=bytes(buf[:n])
        out+=bytes(buf[:invoke('encode_flush',ctx,buf,len(buf))])
        n=invoke('get_lametag_frame',ctx,buf,len(buf))
        if n:out[:n]=bytes(buf[:n])
        Path(name+'.mp3').write_bytes(out)
    invoke('close',ctx)
