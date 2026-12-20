// Saltwater Sprint. Piano and acoustic guitar take turns over a syncopated rhythm section.
const {studio,noise}=require('./mix.cjs')
const {kick,snap,hat,wash,tom,key,bass,finish}=studio(128,56,false)
const chords={
 D:[38,45,54,57,61,64],Bm:[35,42,54,57,62,66],A:[33,40,52,57,61,66],
 G:[31,38,50,54,59,64],E:[40,47,56,59,62,66],Em:[40,47,55,59,62,66],
 Fm:[30,37,52,57,61,68],B:[35,42,51,57,63,66],A7:[33,40,55,59,61,64],
 C:[36,43,52,55,59,64],Gm:[31,38,50,55,58,64]
}
// Each row carries an eight-beat subdivision; fractional starts add anticipations below.
const theme=[
 ['D',78,0,81,83,-1,81,78,76], ['A',73,76,0,81,0,0,-1,73],
 ['Bm',74,0,78,81,83,0,81,78], ['G',79,0,0,78,76,74,-1,76],
 ['Fm',78,73,76,78,0,81,0,76], ['Bm',74,0,71,74,78,0,0,-1],
 ['Em',76,0,79,83,86,0,83,79], ['A7',81,0,0,79,76,-1,73,76]]
const solo=[
 ['G',71,74,0,78,79,0,78,74],['Gm',70,74,0,76,79,76,74,70],
 ['D',69,73,74,78,0,76,74,0],['B',75,0,71,0,66,69,0,66],
 ['Em',67,71,0,74,76,78,79,0],['Fm',81,78,0,76,73,69,0,73],
 ['G',74,78,0,81,83,0,81,79],['A7',76,0,73,0,-1,69,73,76]]
const cruise=[
 ['Bm',83,0,81,78,0,76,74,0],['Fm',73,0,69,73,76,0,78,0],
 ['G',79,78,76,74,71,0,74,78],['D',76,0,74,0,0,-1,69,73],
 ['Em',76,79,0,78,76,74,71,0],['B',75,0,78,81,83,0,0,78],
 ['Em',79,0,76,74,71,74,76,79],['A7',81,0,76,73,69,0,73,76]]
const sunset=[
 ['G',83,0,86,0,81,0,79,78],['A',76,0,0,73,76,81,0,83],
 ['Fm',81,0,80,78,76,0,73,76],['Bm',78,0,74,0,71,0,-1,74],
 ['Em',79,0,78,76,71,0,74,76],['C',79,0,83,84,83,0,79,76],
 ['Gm',77,0,74,70,67,0,70,74],['A7',73,0,76,79,81,0,83,85]]
const rows=[...theme,...solo,...cruise,...theme,...sunset,
 ...cruise.map(([id,...notes])=>[id,...notes.map(n=>n>0?n-12:n)]),...theme.slice(0,3),
 ['G',86,0,83,81,79,0,0,-1],['D',78,81,0,78,74,0,0,71],
 ['E',76,0,80,83,0,81,80,76],['A7',79,0,76,73,69,73,76,79],
 ['D',78,74,0,0,-1,69,74,76]]
for(let bar=0;bar<rows.length;bar++){
 const [id,...mel]=rows[bar],[root,fifth,...ch]=chords[id],at=bar*4
 const next=chords[rows[(bar+1)%rows.length][0]][0]
 const quiet=bar>=32&&bar<36, guitar=bar>=8&&bar<14||bar>=40&&bar<48, last=bar>=48||bar>=24&&bar<32,fill=bar%8===7
 const lift=i=>i*.5+(i%2?.028:0)
 const top=guitar?'guitar-nylon':'piano'
 mel.forEach((n,i)=>{
   if(n<=0)return
   let d=1
   while(mel[i+d]===0)d++
   const t=at+lift(i)+(i===3&&bar%4===0?-.245:0)
   if(i===0&&bar%4===2)key(top,t-.09,n-1,.09,.049,-.1,.17)
   key(top,t,n,.456*d,(guitar?.136:.129)*(i%2?.88:1),-.06,.37,.145)
   if(d>=2||last&&i%2===0)key('piano',t+.015,n-12,.43*d,.052,.12,.34)
   if(last&&i%2===0)key('guitar-nylon',t+.035,n,.41*d,.061,.32,.24)
 })
 // A downstroke on one, muted upstrokes on the "and", with occasional empty beats.
 const strokes=guitar?[0,1.5,2.5]:[0,.5,1.5,2.5,3,3.5]
 if(bar>=16&&bar<24||bar>=36&&bar<48){
   for(const j of [0,1,2,3])key(guitar?'piano':'guitar-nylon',at+j+.25,ch[(bar+j)%4]+12,.45,.063,.35,.37,.14)
 }
 if(quiet){
   for(let j=0;j<8;j++)key('guitar-nylon',at+j*.5,ch[[0,1,2,3,1,2,0,1][j]],.83,.068,.21,.42)
   key('piano',at,root,3,.109,-.18,.42)
   if(bar===35)wash(at,4,true,.78)
   continue
 }
 for(const t of strokes){
   if(fill&&t>2.6)continue
   const up=t%1===.5
   ch.forEach((n,j)=>{
     key('guitar-acoustic',at+t+.019*(up?3-j:j)+(up?.028:0),n,t===0?.415:.205,
       (t===0?.035:up?.028:.021)*(guitar?.64:1),-.46,.21)
   })
 }
 for(const t of (guitar?[0,1,2.5]:[.75,2,3.5])){
   if(fill&&t>=3)continue
   ch.slice(1).forEach((n,j)=>key('piano',at+t+j*.016,n,.48,.032,.44,.31))
 }
 for(const [t,n,d,v] of [[0,root,.81,1],[1.51,fifth,.39,.75],[2,root+12,.445,.76],[2.52,fifth,.425,.74],
     [3.50,next+(next>root?-1:1),.38,.68]]){
   if(guitar&&t===2.52||fill&&t>3)continue
   key('bass-electric',at+t,n,d,.125*v,0,.045)
   bass(at+t,n,d,.082*v,.08)
 }
 for(let j=0;j<4;j++){
   if(j===0||j===2&&!guitar)kick(at+j,.9)
   if(j===1&&!guitar&&bar%2===0)kick(at+1.53,.66)
   if(j%2&&! (j===3&&fill))snap(at+j+.018,guitar?.53:.84)
   hat(at+j,.38,false,-.32)
   hat(at+j+.53,.73+noise()*.055,(bar%2||last)&&j===3,.31)
   if(last)hat(at+j+.77,.28,false,-.51)
 }
 if(bar%4===3){
   if(fill){
     for(let j=0;j<4;j++)tom(at+3+j*.25,58-j*5,.62+.055*j)
   }else{snap(at+3.51,.38,true);hat(at+3.75,.49)}
 }
 if(bar%8===0)wash(at,2.5,false,.77)
 if(fill&&bar<55)wash(at+1.5,2.5,true,.65)
 if(bar===8||bar===10||bar===13||bar===19){
   for(let j=0;j<3;j++)key('piano',at+2.75+.25*j,ch[j+1]+12,.27,.042,.38,.36,.12)
 }
}
finish('coast')
