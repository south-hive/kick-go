// Overdrive — 64 bars, F# minor. The bridge and final drop answer the first hook.
const {studio,noise}=require('./mix.cjs')
const {kick,snap,hat,wash,tom,key,synth,bass,motor,drift,finish}=studio(150,64,true)
const chord={
 D:[38,57,61,66,69],E:[40,59,64,68,71],F:[30,57,61,66,68],
 A:[33,57,61,64,71],B:[35,57,62,66,73],C:[37,56,61,64,68],X:[37,59,61,65,68]
}
const seq='DEFXDECFDEFADEBXFADCEDEXDECFDEBX'
// Starts and durations in sixteenths, intentionally leave holes for bass answers.
const hook=[
 [[0,73,3],[3,69,2],[6,73,2],[8,74,3],[11,73,1],[12,69,2],[15,66,1]],
 [[0,68,4],[5,71,1],[6,76,3],[10,73,2],[12,71,2],[14,68,2]],
 [[0,73,3],[3,68,2],[6,73,2],[8,76,2],[10,73,1],[11,71,3],[14,68,2]],
 [[0,69,5],[6,68,1],[7,69,1],[8,66,4],[13,61,1],[14,64,1],[15,66,1]],
 [[0,69,3],[3,73,2],[6,74,2],[8,78,3],[11,76,1],[12,74,3]],
 [[0,71,2],[2,76,3],[5,80,1],[6,78,3],[9,76,1],[10,71,3],[14,68,1]],
 [[0,69,3],[4,73,2],[6,78,4],[10,76,2],[12,73,2],[14,69,2]],
 [[0,73,5],[6,71,2],[8,68,3],[11,65,1],[12,61,2],[14,68,1],[15,73,1]]
]
const answer=[
 [[0,74,6],[7,73,1],[8,69,4],[13,66,1],[14,69,2]],
 [[0,71,3],[3,73,1],[4,76,6],[10,80,2],[12,76,4]],
 [[0,78,4],[4,73,2],[6,81,4],[10,80,2],[12,78,4]],
 [[0,76,6],[7,73,2],[10,69,3],[14,73,2]]
]
const bridge=[
 [[0,73,4],[5,69,2],[7,68,1],[8,66,6]],
 [[0,64,3],[4,69,2],[6,73,3],[11,71,2],[13,69,2]],
 [[0,66,5],[5,69,1],[6,74,4],[10,73,3],[14,69,2]],
 [[0,68,3],[3,71,2],[6,76,5],[12,73,3]],
 [[0,71,5],[6,76,3],[9,80,3],[12,76,4]],
 [[0,78,6],[7,74,1],[8,73,3],[12,69,3]],
 [[0,68,3],[3,71,2],[6,76,3],[9,80,2],[12,83,3]],
 [[0,80,2],[3,77,2],[6,73,3],[10,68,2]]
]
for(let bar=0;bar<32;bar++){
 const at=4*(bar>=24?bar+32:bar),[root,...ch]=chord[seq[bar]]
 const middle=bar>=16&&bar<24,build=bar>=20&&bar<24,intro=bar<4
 const drop=!intro&&!middle,final=bar>=24
 const turn=[3,15,23,31].includes(bar)
 const stop=turn?3:4
 if(!middle||build){
   for(let j=0;j<stop;j++){
     if(!build||bar>=22||j%2===0)kick(at+j,build?.67:1)
     if(j%2===1)snap(at+j+.012,build?.6:1)
     if(bar!==0)hat(at+j+.5,.92,true)
     if(drop){
       hat(at+j+.25,.32,false,-.4)
       hat(at+j+.75,.44,false,-.4)
       if(final||bar%4===2)hat(at+j,.45,false,.38)
     }
   }
   if(bar%4===3&&!turn){
     snap(at+3.5,.45,true);snap(at+3.75,.64,true)
   }
 }
 if(!middle){
   for(let j=0;j<stop;j++){
     // The bass pulses fall between the kicks; clipped pickups change octave.
     const v=intro?.25:.306
     bass(at+j+.25,root+12,.16,v*.49,.79)
     bass(at+j+.5,root,.395,v,.64)
     if(j===3&&bar%2===1)bass(at+j+.875,root+7,.09,v*.41)
   }
   const pushes=intro?[0,1.5,2.5]:[0,.75,1.5,2,2.75,3.5]
   for(const p of pushes)if(p<stop)ch.slice(0,3).forEach((n,i)=>{
     synth(at+p,n-12,p===0?.62:.36,intro?.084:.11,'chord',[-.2,.18,0][i])
     if(drop&&i!==0)synth(at+p,n,.31,.063,'chord',i===1?.28:-.28)
   })
   if(intro||bar>=12){
     const pattern=[0,1,2,3,2,1,0,2,1,2,3,1,2,1,0,1]
     for(let i=0;i<stop*4;i++)if(intro||i%2)synth(at+i/4,ch[pattern[i]]+12,.19,intro?.091:.052,'pluck',i%4===1?-.55:.55)
   }
   if(intro){
     ch.forEach((n,j)=>key('piano',at+j*.014,n,1.31,.043,(j-2)*.18,.26))
     if(bar===2)key('piano',at+1.5,78,1.3,.078,.07,.44,.26)
   }
 }else{
   const off=bar-16
   ch.forEach((n,j)=>{
     synth(at,n-12,turn?2.5:3.62,.105,'pad',j%2?.16:-.16)
     key('piano',at+.044*j,n-12,1.75,.044,-.25+j*.1,.55)
   })
   bass(at,root,turn?2.3:3.66,.154,.06)
   for(let j=0;j<stop*2;j++)
     key('piano',at+j/2,ch[[0,1,2,3,2,1,2,1][j]],.6,.034,.37,.44)
   for(const [t,n,d] of bridge[off]) {
     key('piano',at+t/4,n,d/4,.107,-.08,.49,.28)
     if(build)synth(at+t/4,n,d/4,.107,'lead')
   }
   if(build) {
     const stride=bar===20?4:bar===21?2:bar===22?1:.5
     for(let i=0;i<stop*4;i+=stride)snap(at+i/4,.24+.46*((off-4)+i/16)/4+(i%4===0?.18:0),true)
   }
 }
 if(drop){
   const line=bar>=12&&bar<16?answer[bar-12]:hook[bar-(final?24:4)]
   let prev=line[0][1]
   for (const [t,n,len] of line) {
     if(t>=stop*4)continue
     const d=minLen(len,t,stop)
     synth(at+t/4,n,d,.326,'lead',0,Math.abs(n-prev)<=5?prev:n)
     key('piano',at+t/4,n,d,.047,-.11,.32,.13)
     if(final&&len>=3) {
       const interval=ch.reduce((a,b)=>Math.abs(b-(n-5))<Math.abs(a-(n-5))?b:a)
       if(n-interval>=3)synth(at+t/4,interval,d,.115,'lead',.18)
       key('piano',at+t/4,n+12,d,.036,.17,.39)
     }
     prev=n
   }
 }
 if([0,4,12,16,24,28].includes(bar))wash(at,3.5,false,1.08)
 if([2,10,14,30].includes(bar))wash(at,7.75,true,.69)
 if(bar===20)wash(at,15,true,1.28)
 if(turn) {
   for(let k=0;k<3;k++)tom(at+2.5+k*.25,57-k*4,.68)
   if(bar!==23)hat(at+3.5,.65,true)
 }
 if(bar===0||bar===21)motor(at,bar===0?7.8:10.9,.063)
 if(bar===7||bar===27)motor(at+1,3,.036)
}
function minLen(n,t,stop){return Math.min(n*.95/4,stop-t/4)}
// A second lap: build from 150 to 174, cut across the apex, then
// answer the opening theme over a broken beat before the final chorus.
const sprint=[
 [[0,66,2],[3,69,2],[6,73,3],[10,69,2],[12,68,2],[14,66,2]],
 [[0,64,3],[4,68,2],[6,71,2],[9,76,4],[14,73,2]],
 [[0,74,5],[6,73,2],[8,69,3],[12,66,2],[14,69,2]],
 [[0,68,2],[3,71,2],[6,73,5],[12,68,2],[14,65,2]],
 [[0,78,3],[3,76,1],[4,73,2],[6,69,2],[8,73,4],[13,76,2]],
 [[0,76,2],[2,80,2],[4,81,3],[8,80,2],[10,76,4],[14,71,2]],
 [[0,74,2],[2,78,2],[4,81,2],[6,85,3],[10,81,2],[12,78,3]],
 [[0,80,2],[2,77,2],[4,73,5],[10,77,2],[12,80,4]]
]
const route='FEDXFEBX'+'FEDA'+'BXFX'+'DEFA'+'BEFX'+'BADE'+'DEBX'
for(let i=0;i<32;i++){
 const at=96+i*4,[root,...ch]=chord[route[i]],brake=i===7||i===15||i===31
 const end=brake?2:i===23?3:4,breaks=i>=16&&i<24,calm=i>=24&&i<28
 const line=i<8?sprint[i]:i<16?hook[i-8]:i<24?answer[i%4]:bridge[i-24]
 if([0,8,16,24].includes(i))wash(at,3.5,false,1.2)
 if([4,12,28].includes(i))wash(at,14,true,.97)
 if([2,11,29].includes(i))motor(at,9,.076)
 if(i===7||i===15)drift(at+.8,3.6,i===7?1:-1)
 for(let j=0;j<end;j++){
   if(!calm){
     if(breaks){
       if(j===0||j===2)kick(at+j+(j?.5:0))
       if(j===3)kick(at+3.75,.48)
     }else kick(at+j,i>=28?.76:1)
     if(j%2)snap(at+j+.008,1)
     hat(at+j+.5,.9,true)
     for(let k=0;k<4;k++)hat(at+j+k/4,k%2?.43:.27,false,k%2?-.5:.42)
     if(i>=4&&i<16&&j%2)hat(at+j+.875,.49,false,.54)
   }
   if(i<24){
     bass(at+j+.22,root+12,.15,.145,.89)
     bass(at+j+.47,root,.29,.33,.88)
     if((j+i)%2===0)bass(at+j+.76,root+12,.15,.18,.83)
     ch.slice(0,3).forEach((n,k)=>synth(at+j+(j%2?.44:0),n-12,.47,.127,'chord',(k-1)*.26))
     for(let k=0;k<4;k++)if(k%2||i<8)synth(at+j+k/4,ch[(k+j)%4]+12,.16,.078,'pluck',k<2?-.59:.59)
   }else{
     key('piano',at+j,ch[j],.66,.062,-.27,.33)
     key('piano',at+j+.5,ch[3-j],.54,.043,.28,.4)
   }
 }
 if(i>=24){
   bass(at,root,end-.25,.18,.18)
   ch.forEach((n,k)=>synth(at,n-12,end-.3,.098,'pad',k%2?.21:-.21))
 }
 let prev=line[0][1]
 for(const [t,n,len] of line)if(t<4*end){
   const d=minLen(len,t,end)
   if(!calm)synth(at+t/4,n,d,.32,'lead',0,Math.abs(n-prev)<6?prev:n)
   key('piano',at+t/4,n,d,calm?.132:.059,-.07,.36,.18)
   if(i>=8&&i<16&&len>=3)synth(at+t/4,n-12,d,.124,'lead',.15)
   if(breaks)key('piano',at+t/4+.02,n+12,d,.041,.25,.4)
   prev=n
 }
 if(i===6||i===14||i>=28){
   const step=i===30?.125:i===31?.0625:i===28?.5:.25
   for(let j=0;j<end;j+=step)snap(at+j,.22+.32*j/end,true)
 }
 if(brake){
   for(let j=0;j<3;j++)tom(at+1.5+j*.25,57-j*5,.81)
   if(i===31)motor(at+1,3,.1)
 }else if(i%4===3)for(let j=0;j<3;j++)snap(at+3.25+j*.25,.41+j*.1,true)
}
finish('night')
