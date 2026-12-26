export const voices=['SINE','PULSE','SAW','BASS','BELL','KICK','SNARE','HAT']
export const pattern=()=>Array(256).fill(null)
export const fresh=()=>({bpm:120,patterns:[pattern()]})
export const note=n=>n===null?'---':'C-C#D-D#E-F-F#G-G#A-A#B-'.slice(n%12*2,n%12*2+2)+(Math.floor(n/12)-1)

export function validate(s){
  if(!Number.isInteger(s?.bpm)||s.bpm<60||s.bpm>240||
     !Array.isArray(s.patterns)||!s.patterns.length||s.patterns.length>8)
    throw Error('Invalid song')
  for(const p of s.patterns){
    if(!Array.isArray(p)||p.length!==256)throw Error('Invalid pattern')
    for(const n of p)if(n!==null&&(!Number.isInteger(n)||n<24||n>107))throw Error('Invalid pitch')
  }
  return {bpm:s.bpm,patterns:s.patterns}
}

// Sixteenth-note rows. Each lane is monophonic, retriggering on its next event.
export function wav(song){
  const {patterns,bpm}=validate(song)
  const rate=22050, step=rate*15/bpm, tau=2*Math.PI
  const data=patterns.flat(), mix=new Float32Array(Math.round(step*data.length/8))
  let seed=11
  for(let i=0;i<data.length;i++){
    if(data[i]===null)continue
    const lane=i%8, f=440*2**((data[i]-69)/12)
    let span=1
    while(span<4&&data[i+span*8]===null)span++
    const start=Math.round(Math.floor(i/8)*step)
    const length=Math.min(Math.round(span*step),mix.length-start)
    for(let j=0;j<length;j++){
      const t=j/rate, phase=f*t, a=tau*phase
      let v
      switch(lane){
        case 0:v=Math.sin(a);break
        case 1:v=(phase%1<.35?.65:-.35);break
        case 2:v=phase%1-.5;break
        case 3:v=Math.sin(a/2)+.25*Math.sin(a);break
        case 4:v=Math.sin(a+2*Math.sin(2.01*a)*Math.exp(-6*t));break
        case 5:v=Math.sin(tau*(52*t+3*(1-Math.exp(-40*t))))*Math.exp(-12*t);break
        default:
          seed=(Math.imul(seed,1664525)+1013904223)>>>0
          v=(seed/2147483648-1)*Math.exp(-(lane===6?18:55)*t)
      }
      mix[start+j]+=v*Math.min(1,j/40,(length-j)/100)*Math.exp(-3*t)
    }
  }
  const b=Buffer.alloc(44+2*mix.length)
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8)
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
  b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28)
  b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36)
  b.writeUInt32LE(b.length-44,40)
  for(let i=0;i<mix.length;i++)b.writeInt16LE(Math.round(31000*Math.tanh(.38*mix[i])),44+2*i)
  return b
}
