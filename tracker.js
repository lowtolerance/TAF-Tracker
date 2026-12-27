import {clip,measure} from './vendor/src/term/measure.js'
import {fresh,pattern,voices,note} from './song.js'

const keys='zsxdcvgbhnjm'
const clamp=(x,n)=>Math.max(0,Math.min(x,n))
const pad=x=>String(x).padStart(2,'0')

export async function tracker(ui){
  const {song=fresh(),save,publish,play,title='untitled'}=ui.services
  let row=0,lane=0,page=0,oct=4,top=0,msg='',dialog='',dirty=false
  let player=null,start=0,history=[],clipboard=null,revision=0,layout=''
  const pointer=ui.capabilities?.pointer===false?null:ui.openPointer?.()
  function stop(){player?.kill();player=null}
  function edit(){
    stop()
    history.push({copy:structuredClone(song),page,row,lane})
    if(history.length>64)history.shift()
    dirty=true
  }
  try{
    while(true){
      const {screen:s,cols,rows}=ui
      const still=ui.reducedMotion||ui.capabilities?.reducedMotion
      const h=clamp(rows-6,32),small=cols<80||rows<14
      if(player){
        const pos=Math.floor((Date.now()-start)*song.bpm/15000)
        if(pos>=song.patterns.length*32)stop()
        else if(!still){page=Math.floor(pos/32);row=pos%32}
      }
      top=clamp(Math.min(row,Math.max(top,row-h+1)),32-h)
      const id=[cols,rows,top,page,dialog].join('/')
      if(id!==layout){layout=id;revision++}
      s.clear();s.hideCursor()
      const hits=[]
      function bar(x,y,txt,cmd,fg=15,bg=4){
        s.put(x,y,txt,{fg,bg})
        if(cmd)hits.push({x,y,end:x+txt.length,cmd})
      }
      if(small)bar(0,0,dialog?'Y confirm / Esc cancel':'Resize to 80x14 or Q to exit')
      else{
        bar(0,0,' TAF / TRACKER ',null,0,14)
        bar(16,0,(dirty?'*':' ')+clip(measure(title,{encoding:ui.capabilities?.encoding??'utf8',width:'grapheme'}),24),null,15,0)
        if(play)bar(43,0,player?' STOP ':' PLAY ',' ',0,10)
        bar(50,0,' W SAVE ','w')
        if(publish)bar(59,0,' P FM ','p',0,13)
        bar(66,0,' U UNDO ','u')
        bar(74,0,' Q ','q')
        bar(0,1,' - ','-');bar(3,1,' BPM '+song.bpm.toString().padStart(3)+' ',null,11,0);bar(12,1,' + ','+')
        bar(17,1,' [ ','[');bar(20,1,' OCT '+oct+' ',null,14,0);bar(27,1,' ] ',']')
        bar(32,1,' < ',',');bar(35,1,' PAT '+pad(page+1)+'/'+pad(song.patterns.length)+' ',null,15,0)
        bar(46,1,' > ','.');bar(51,1,' A ADD ','a');bar(59,1,' K COPY ','k');bar(68,1,' L PASTE ','l')
        for(let i=0;i<8;i++)bar(5+i*9,2,voices[i].padStart(6)+'  ',null,i===lane?0:15,i===lane?14:4)
        for(let y=0;y<h;y++){
          const r=top+y
          bar(0,y+3,' '+pad(r)+' ',null,r===row?0:r%4?8:11,r===row?11:0)
          for(let i=0;i<8;i++){
            const n=song.patterns[page][8*r+i],sel=r===row&&i===lane
            bar(5+9*i,y+3,'  '+note(n)+'   ',null,sel?0:n!==null?i<5?14:13:r%4?8:7,sel?11:r===row?4:0)
          }
        }
        for(let i=0;i<12;i++)bar(i*6,rows-3,' '+keys[i].toUpperCase()+note(12*(oct+1)+i)+' ',keys[i],i%2?14:15,4)
        bar(72,rows-3,' DEL ','delete')
        bar(0,rows-2,' Arrows move   '+(play?'Space play':'W export')+'   Del clear   '+(pointer?'Click cell then pitch   ':'')+'1-8 lane ',null,7,0)
        bar(0,rows-1,(dialog?dialog+'  Y / Esc':msg||' Enter notes with Z S X D C V G B H N J M   /   One row = 1/16').slice(0,79),null,11,0)
      }
      let event
      const refresh=player?Math.max(still?250:30,Math.ceil(1000/Math.max(1,ui.capabilities?.maxFPS ?? 34))):undefined
      if(pointer){pointer.flush(revision);event=await pointer.read(refresh)}
      else{ui.flush();event={key:await ui.key(refresh)}}
      if(!event)continue
      let cmd
      if(event.kind==='pointer'){
        if(ui.cols!==cols||ui.rows!==rows||event.revision!=null&&event.revision!==revision)continue
        if(small||dialog||event.button!==0||event.action!=='press')continue
        const {col:x,row:y}=event
        if(x>=5&&x<77&&y>=2&&y<3+h){
          stop();lane=Math.floor((x-5)/9);if(y>2)row=top+y-3
          continue
        }
        cmd=hits.find(b=>b.y===y&&x>=b.x&&x<b.end)?.cmd
      }else{
        const k=event.key
        cmd=k?.name==='char'?k.ch.toLowerCase():k?.name
      }
      if(!cmd||cmd==='resize')continue
      msg=''
      if(dialog){
        if(cmd==='y'){
          if(dialog.startsWith('Discard'))return
          try{msg=await publish(structuredClone(song))}catch{msg='FM upload unconfirmed. Check the station before retrying.'}
        }
        dialog=''
        continue
      }
      if(cmd==='q'){if(!dirty)return;stop();dialog='Discard unsaved edits?';continue}
      if(small)continue
      if(cmd===' '){
        if(player)stop()
        else if(!play)msg='Playback unavailable. W saves WAV.'
        else try{player=play(song,error=>{player=null;msg=error});start=Date.now()}catch{msg='Playback unavailable. W saves WAV.'}
        continue
      }
      if(cmd==='escape'){stop();continue}
      if(cmd==='w'){
        try{await save(song);dirty=false;msg='Saved project and WAV'}catch{msg='Save failed. Check write access.'}
        continue
      }
      if(cmd==='p'){
        stop()
        if(!publish)msg='Set NIGHTLINE_FM_KEY before startup to publish'
        else if(!song.patterns.some(p=>p.some(n=>n!==null)))msg='Add notes before publishing'
        else dialog='Publish '+title+' publicly on Nightline FM?'
        continue
      }
      stop()
      if(cmd==='left'||cmd==='right')lane=(lane+(cmd==='left'?7:1))%8
      if(cmd==='up'||cmd==='down')row=(row+(cmd==='up'?31:1))%32
      if(/^[1-8]$/.test(cmd))lane=Number(cmd)-1
      if(cmd==='['||cmd===']')oct=1+clamp(oct-1+(cmd==='['?-1:1),6)
      if(cmd===','||cmd==='.')page=clamp(page+(cmd===','?-1:1),song.patterns.length-1)
      if(cmd==='+'||cmd==='='||cmd==='-'){edit();song.bpm=60+clamp(song.bpm-60+(cmd==='-'?-1:1),180)}
      if(cmd==='a'&&song.patterns.length<8){edit();page=song.patterns.push(pattern())-1;row=0}
      if(cmd==='k'){clipboard=song.patterns[page].slice();msg='Pattern copied'}
      if(cmd==='l'&&clipboard){edit();song.patterns[page]=clipboard.slice()}
      if(cmd==='u'&&history.length){
        const h=history.pop();Object.assign(song,h.copy);page=h.page;row=h.row;lane=h.lane;dirty=true
      }
      const pitch=cmd.length===1?keys.indexOf(cmd):-1
      if(pitch>=0||cmd==='delete'||cmd==='backspace'){
        edit();song.patterns[page][8*row+lane]=pitch<0?null:12*(oct+1)+pitch
        row=(row+1)%32
      }
    }
  }finally{stop();pointer?.close()}
}
