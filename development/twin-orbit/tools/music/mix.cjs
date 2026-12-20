// Offline stereo renderer. Events are specified in beats. Tails wrap at the loop point.
const fs=require('node:fs'),path=require('node:path')
const rate=44100, {PI,sin,cos,exp,abs,min,max,sqrt,floor,round,tanh}=Math
const tau=2*PI
let seed=900
const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
const noise=()=>random()*2-1
const hz=n=>440*2**((n-69)/12)
const sources=process.env.ORBIT_SAMPLES||'samples'
const loaded=new Map()
function bank(name,note){
  if(!loaded.has(name)){
    const files=fs.readdirSync(path.join(sources,name)).filter(f=>/^[A-G]s?\d.wav$/.test(f))
    loaded.set(name,files.map(f=>({path:path.join(sources,name,f),
      pitch:12*(1+Number(f.at(-5)))+({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[f[0]]+(f[1]==='s'?1:0)})))
  }
  const sound=loaded.get(name).reduce((a,b)=>abs(note-a.pitch)<abs(note-b.pitch)?a:b)
  if(!sound.samples){
    const w=fs.readFileSync(sound.path),start=w.indexOf('data')+8
    if(w.readUInt16LE(22)!==1||w.readUInt16LE(34)!==16||w.readUInt32LE(24)!==rate)throw Error(sound.path)
    const pcm=new Int16Array(w.buffer,w.byteOffset+start,w.readUInt32LE(start-4)/2)
    let peak=0,ss=0,offset=0
    for(let i=0;i<pcm.length;i++)peak=max(peak,abs(pcm[i]))
    while(offset<pcm.length&&abs(pcm[offset])<peak*.036)offset++
    offset=max(0,offset-165)
    const size=min(rate*.32,pcm.length-offset)
    for(let i=0;i<size;i++)ss+=pcm[i+offset]**2
    const amp=1/max(peak/4.5,sqrt(ss/size))
    sound.samples=Float32Array.from(pcm.subarray(offset),(x,i)=>x*amp*min(1,i/55))
  }
  return sound
}
function studio(bpm,bars,night){
  // Integrate tempo in beat space. Keep sample pitch and transients intact.
  const tempo=b=>!night?bpm:b<96?150:b<128?150+(b-96)*.75:b<160?174:b<176?174-(b-160)*1.5:150
  const beat=60/bpm, grid=[0]
  for(let i=0;i<bars*4;i++)grid.push(grid[i]+60/tempo(i+.5))
  const count=round(grid.at(-1)*rate)
  const sample=b=>b<0?round(b*beat*rate):round((grid[floor(b)]+(b%1)*60/tempo(b))*rate)
  const stereo=()=>[new Float32Array(count),new Float32Array(count)]
  const drums=stereo(),music=stereo(),room=stereo(),delay=stereo(),low=stereo()
  const duck=new Float32Array(count)
  // Panning, FX sends and microtiming are independent for each hit.
  function voice(bus,at,sec,vol,pan,rev,dly,fn){
    let j=(sample(at)+count)%count
    const moving=typeof pan==='function'
    const left=moving?0:vol*sqrt(1-pan),right=moving?0:vol*sqrt(1+pan)
    const samples=round(sec*rate)
    for(let i=0;i<samples;i++){
      const t=i/rate
      const a=fn(t,i)*min(1,i/20,(samples-i)/95)
      const pos=moving?pan(i/samples):0
      const l=a*(moving?vol*sqrt(1-pos):left), r=a*(moving?vol*sqrt(1+pos):right)
      bus[0][j]+=l;bus[1][j]+=r
      if(rev){room[0][j]+=l*rev;room[1][j]+=r*rev}
      if(dly){delay[0][j]+=l*dly;delay[1][j]+=r*dly}
      if(++j===count)j=0
    }
  }
  function key(name,at,n,d,v,p=0,rev=.24,echo=0){
    const {samples:s,pitch}=bank(name,n)
    const inc=2**((n-pitch)/12), hold=d*beat, rel=name==='piano'?.21:.1
    const dur=min((s.length-2)/inc/rate,hold+rel)
    voice(name==='bass-electric'?low:music,at+noise()*.009,dur,v*(1+.035*noise()),p,rev,echo,(t,i)=>{
      const pos=i*inc,j=floor(pos)
      return (s[j]+(s[j+1]-s[j])*(pos-j))*(t>hold?((hold+rel-t)/rel)**2:1)
    })
  }
  function kick(at,v=1){
    for(let i=0;i<rate*.34;i++){
      let j=(sample(at)+i)%count
      const t=i/rate
      duck[j]=max(duck[j],min(1,t/.002)*exp(-max(0,t-.055)*(night?14:18))*v)
    }
    voice(drums,at,.36,v*(night?.60:.57),0,.025,0,t=>{
      const phase=tau*((night?53:59)*t+1.87*(1-exp(-58*t))+1.13*(1-exp(-260*t)))
      return tanh(1.65*sin(phase)*exp(-11.8*t)+.43*noise()*exp(-440*t)) * min(1,(.36-t)/.11)
    })
  }
  function snap(at,v=1,roll=false){
    let prev=0,b=0,mid=0
    voice(drums,at,.28,.405*v,0,.31,0,t=>{
      const x=noise(), hi=x-prev;prev=x;b+=.45*(hi-b)
      mid+=.28*(x-mid)
      const env=roll?exp(-27*t):(.44*exp(-155*(t%.011))*(t<.033)+.85*exp(-19*t))
      return .74*sin(tau*(188*t+.76*(1-exp(-120*t))))*exp(-31*t)+(b+1.02*mid)*env+hi*.135*exp(-16*t)
    })
  }
  function hat(at,v,open=false,pan=.23){
    let prev=0,h=0,smooth=0
    const life=open?.32:.088
    voice(drums,at,life,.115*v,pan,.15,0,t=>{
      const x=noise(),high=x-prev;prev=x
      h+=.76*(high-h)
      smooth+=.56*(x-smooth)
      return (high*.33+.42*h+.58*smooth+.13*sin(tau*7863*t)*sin(tau*1241*t))*exp(-(open?13:65)*t)
    })
  }
  function wash(at,d,rise=false,v=1){
    let a=0,b=0
    const dur=d*beat
    voice(drums,at,dur,.135*v,noise()*.15,.58,.07,t=>{
      const u=rise?t/dur:1-t/dur,x=noise()
      a+=(.02+.72*u*u)*(x-a);b+=.17*(a-b)
      return (a-b)*u**(rise?1.8:3.1)
    })
  }
  function tom(at,n,v){
    voice(drums,at,.29,.31*v,noise()*.47,.26,0,t=>sin(tau*(hz(n)*t+.75*(1-exp(-54*t))))*exp(-16*t)+noise()*.4*exp(-150*t))
  }
  function bass(at,n,d,v,grit=.5){
    let filter=0
    voice(low,at,d*beat+.024,v,0,0,0,t=>{
      const phase=tau*t*hz(n)
      const body=sin(phase)+.44*sin(phase*2)+.29*sin(phase*3)
      const growl=sin(phase*2+grit*2.5*sin(phase*3)*exp(-13*t))
      filter+=.14*(tanh(body*1.32+grit*growl)-filter)
      return filter*min(1,t/.004,(d*beat+.024-t)/.029)
    })
  }
  // PolyBLEP saw oscillators. Separate phase and detune per unison voice.
  function saw(p,dt){
    let s=2*p-1
    if(p<dt){let u=p/dt;s-=2*u-u*u-1}
    if(p>1-dt){let u=(p-1)/dt;s-=u*u+2*u+1}
    return s
  }
  function synth(at,n,d,vol,style='lead',pan=0,from=n){
    const pluck=style==='pluck',pad=style==='pad',lead=style==='lead'
    const width=lead?.69:pad?.72:pluck?.24:.59
    const copies=pluck?2:lead?7:5
    const attack=pad?.055:lead?.009:.003
    const hold=d*beat,release=pad?.28:pluck?.13:lead?.066:.052
    for(let j=0;j<copies;j++){
      const f=j/(copies-1)*2-1,dt=hz(n)/rate*2**(f*(lead?15:9)/1200),bend=hz(from)/hz(n)-1
      let phase=random(),sub=random(),lp=0,lp2=0,dc=0
      voice(music,at,hold+release,vol/sqrt(copies),pan+f*width,pad?.32:lead?.24:.15,lead?.225:pluck?.26:0,t=>{
        const inc=dt*(1+bend*exp(-t*62)+(lead&&t>.12?.0035*sin(t*34):0))
        phase+=inc;if(phase>1)phase--
        sub+=inc*.5;if(sub>1)sub--
        const a=saw(phase,inc)
        const bright=lead?.49+.34*exp(-13*t):pluck?.05+.62*exp(-25*t):pad?.07:.19+.36*exp(-11*t)
        const x=a+(lead?.32*saw(sub,inc*.5)+.32*saw(2*phase%1,2*inc):0)
        lp+=bright*(x-lp);lp2+=bright*(lp-lp2)
        dc+=.018*(lp2-dc)
        return (lp2-dc)*min(1,t/attack)*max(0,min(1,(hold+release-t)/release))**2*(pluck?exp(-10*t):.7+.3*exp(-6*t))
      })
    }
  }
  function motor(at,d,v){
    let phase=0,lp=0
    voice(music,at,d*beat,v,.2,.38,0,t=>{
      const u=t/(d*beat), speed=51+u*90+(u*2%1)*29
      phase+=tau*speed/rate
      lp+=.13*(noise()-lp)
      return (sin(phase*2+.65*sin(phase))+sin(phase*4)*.44+sin(phase*7)*.2+lp)*sin(PI*u)**2
    })
  }
  // A pass across the stereo field. A falling engine harmonic and two
  // narrow, slipping bands of tyre noise move in opposite pitch directions.
  function drift(at,beats,dir){
    const dur=(sample(at+beats)-sample(at))/rate
    let phase=0,y=0,z=0,v=0,w=0,lp=0
    voice(music,at,dur,.18,u=>dir*.93*tanh(7*(u-.48)),.36,.12,t=>{
      const u=t/dur,x=noise(),bend=sin(PI*u)
      phase+=tau*(113+68*bend-61*tanh(10*(u-.47))+7*sin(t*21))/rate
      const engine=sin(phase)+.59*sin(phase*2)+.35*sin(phase*3+.42*sin(phase*2))
      lp+=.042*(x-lp)
      const f=tau*(780+550*bend+46*sin(29*t)+22*sin(71*t)+lp*120)/rate
      z+=f*y;y+=f*(x-z-.085*y)
      w+=1.57*f*v;v+=1.57*f*(x-w-.12*v)
      const skid=(.44*y+.25*v)*bend**2*(.82+.18*sin(19*t))
      return bend**1.2*(.57*engine+skid+lp)
    })
  }
  function finish(id) {
    // Three dotted-eighth stereo echoes. Wrap sends before applying room reflections.
    for(let side=0;side<2;side++)for(let i=0;i<count;i++){
      const v=delay[side][i]
      for(let j=1;j<=3;j++)music[(side+j)%2][(i+round(beat*.75*j*rate))%count]+=v*.39**(j-1)
    }
    for(let side=0;side<2;side++){
      for(const delayMs of (side?[31,41,47,61,73,83]:[29,37,53,59,71,89])){
        const len=round(delayMs*rate/1000),ring=new Float32Array(len)
        let j=0,y=0
        for(let i=-rate*2;i<count;i++){
          const k=i<0?count+i:i
          const input=room[side][k]*.67+room[1-side][k]*.33
          const r=ring[j]
          y+=(r-y)*.42
          ring[j]=input+.68*y
          if(i>=0)music[side][i]+=r*.305
          if(++j===len)j=0
        }
      }
    }
    const out=stereo()
    let peak=0,ss=0,env=0
    for(let j=0;j<count;j++){
      let big=0
      for(let i=0;i<2;i++){
        const tone=music[i][j]*(1-(night?.68:.29)*duck[j])
        const bottom=low[i][j]*(1-(night?.85:.46)*duck[j])
        const x=drums[i][j]+tone+bottom
        out[i][j]=x;big=max(big,abs(x))
      }
      env+=(big-env)*(big>env?.011:.00023)
      const g=(1+max(0,env-.275)*2.4)**(-.61)
      for(let i=0;i<2;i++){out[i][j]*=g;peak=max(peak,abs(out[i][j]));ss+=out[i][j]**2}
    }
    const gain=.234/sqrt(ss/(count*2)), wav=Buffer.alloc(44+count*4)
    wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16)
    wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*4,28)
    wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(count*4,40)
    let power=0,corr=0
    for(let i=0;i<count;i++){
      const l=.909*tanh(out[0][i]*gain),r=.909*tanh(out[1][i]*gain)
      power+=l*l+r*r;corr+=l*r
      wav.writeInt16LE(round(l*32767),44+4*i);wav.writeInt16LE(round(r*32767),46+4*i)
    }
    console.log(id,{seconds:count/rate,peak:.909*tanh(peak*gain),rms:sqrt(power/(2*count)),correlation:corr*2/power})
    fs.writeFileSync(id+'.wav',wav)
  }
  return {kick,snap,hat,wash,tom,key,synth,bass,motor,drift,finish}
}
module.exports={studio,noise}
