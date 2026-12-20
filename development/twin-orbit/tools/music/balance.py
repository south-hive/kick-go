import sys,subprocess,wave,array,math
for name in sys.argv[1:]:
 src=wave.open(name+'.wav','rb')
 wav=array.array('h',src.readframes(src.getnframes()))
 spec=array.array('f',subprocess.check_output(['/tmp/fft','4096'],input=wav[::2].tobytes()))
 bands=[1,23,65,180,500,1300,2900,6200,12910]
 print(name,bands)
 for k in range(8):
  t0,t1=[len(spec)//2400*x//8 for x in [k,k+1]]
  g=[]
  for a,b in zip(bands,bands[1:]):
   def power(j):
    f=j*2400
    return sum(v*v for v in spec[f+round(a*8192/44100):f+round(b*8192/44100)])/(6*32768*32768)
   g.append(round(10*math.log10(sum(power(j) for j in range(t0,t1,7))/len(range(t0,t1,7)))))
  print(k,g)
