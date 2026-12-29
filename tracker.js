import {styleBars} from './chrome.js'
import {clip,measure} from './vendor/src/term/measure.js'
import {fresh,pattern,voices,note} from './song.js'

const keys='zsxdcvgbhnjm'
const steps=[1,2,4,8,0]
const clamp=(x,n)=>Math.max(0,Math.min(x,n))
const pad=x=>String(x).padStart(2,'0')

export async function tracker(ui){
  const {song=fresh(),save,publish,play,title='untitled',check}=ui.services
  let row=0,lane=0,page=0,oct=4,top=0,msg='',dialog='',help=false
  let player=null,clipboard=null,revision=0,layout='',step=1,solo=-1
  let version=0,nextVersion=0,savedVersion=0
  const history=[],future=[],muted=new Set()
  const pointer=ui.capabilities?.pointer===false?null:ui.openPointer?.()
  function stop(){
    const previous=player
    player=null
    previous?.handle?.kill()
  }
  function snapshot(){return {copy:structuredClone(song),page,row,lane,version}}
  function edit(){
    history.push(snapshot())
    if(history.length>64)history.shift()
    future.length=0
    version=++nextVersion
  }
  function restore(from,to){
    if(!from.length)return
    to.push(snapshot())
    const h=from.pop()
    Object.assign(song,h.copy)
    page=h.page;row=h.row;lane=h.lane;version=h.version
  }
  function audible(i){return solo<0?!muted.has(i):i===solo}
  function preview(single){
    if(!play){msg='Playback unavailable';return}
    // The monitor mix never changes the file, the FM submission or undo.
    const patterns=single?[song.patterns[page]]:song.patterns
    const mix={bpm:song.bpm,patterns:patterns.map(p=>p.map((v,i)=>audible(i%8)?v:null))}
    const run={start:Date.now(),offset:single?page:0,count:patterns.length,single}
    player=run
    try{
      run.handle=play(mix,result=>{
        if(player!==run)return
        player=null
        msg=result
      })
    }catch{player=null;msg='Playback unavailable'}
  }
  try{
    while(true){
      check?.()
      const {screen:s,cols,rows,capabilities:caps}=ui
      const still=ui.reducedMotion||caps?.reducedMotion||caps?.plain||['slow','blocked'].includes(caps?.linkQuality)
      const profile={encoding:caps?.encoding??'utf8',width:'grapheme'}
      const fit=(text,n)=>clip(measure(String(text),profile),n)
      const h=clamp(rows-6,32),small=cols<32||rows<14,narrow=cols<48,compact=cols<80||rows<18
      const left=compact?4:5,stride=narrow?Math.min(4,Math.floor((cols-left)/8)):compact?5:9
      const dirty=version!==savedVersion
      if(player&&!still){
        // Let the audio host signal completion. Decoder startup is not part
        // of the audio, so a wall-clock timeout would cut off the last beat.
        const pos=clamp(Math.floor((Date.now()-player.start)*song.bpm/15000),player.count*32-1)
        page=player.offset+Math.floor(pos/32)
        row=pos%32
      }
      top=clamp(Math.min(row,Math.max(top,row-h+1)),32-h)
      const id=[cols,rows,top,page,dialog,help,oct,!!player].join('/')
      if(id!==layout){layout=id;revision++}
      s.clear();s.hideCursor()
      const hits=[]
      function bar(x,y,txt,cmd,fg=15,bg=4){
        s.put(x,y,txt,{fg,bg})
        if(cmd)hits.push({x,y,end:x+txt.length,cmd})
      }
      const discard=dialog.startsWith('Discard')
      const compactDiscard='Discard? Y/Esc'
      if(small){
        const prompt=discard&&cols>=compactDiscard.length?compactDiscard:'Esc cancels / Resize to confirm'
        const actions=(save?'W save  ':'')+'Q exit  Resize to 32x14'
        bar(0,0,fit(dialog?prompt:actions,cols))
        if(rows>1&&!dialog&&msg)bar(0,1,fit(msg,cols))
      }
      else if(help){
        const lines=[
          ' TAF / TRACKER    ? or Esc returns',
          ' Arrows move    1-8 lane    Home/End first/last',
          ' Z S X D C V G B H N J M  enter pitch',
          ' [ ] octave    Del clear    F step 1/2/4/8/0',
          ' - + tempo     , . previous / next pattern',
          ' A append      K copy       L paste pattern',
          ' U undo        R redo       Q quit',
          ...(play?[' Space play song    Enter play pattern',
            ' T mute lane   O solo lane   Esc stop',
            ' Mute and solo affect previews only.']:[]),
          ...(save?[' W save project and full WAV']:[]),
          ...(publish?[' P then Y submit full song to Nightline FM']:[])
        ]
        lines.forEach((t,y)=>bar(0,y,fit(t,cols),null,y?15:0,y?0:14))
      }else{
        const name=(dirty?'*':' ')+fit(title,compact?13:24)
        if(narrow){
          bar(0,0,(dirty?'*':' ')+fit(title,8),null,15,0)
          if(play)bar(9,0,player?' STOP ':' PLAY ',' ',0,10)
          if(save)bar(15,0,' W ','w')
          if(publish)bar(18,0,' FM ','p',0,13)
          bar(22,0,' U ','u');bar(25,0,' ? ','?');bar(28,0,' Q ','q')
          bar(0,1,' - ','-');bar(3,1,pad(song.bpm),null,11,0);bar(6,1,' + ','+')
          bar(9,1,' [ ','[');bar(12,1,'O'+oct,null,14,0);bar(14,1,' ] ',']')
          bar(17,1,' < ',',');bar(20,1,fit('P'+(page+1)+'/'+song.patterns.length,8),null,15,0)
          bar(28,1,' > ','.')
        }else if(compact){
          bar(0,0,' TRACKER ',null,0,14);bar(9,0,name,null,15,0)
          if(play)bar(24,0,player?' STOP ':' PLAY ',' ',0,10)
          if(save)bar(31,0,' W ','w')
          if(publish)bar(35,0,' FM ','p',0,13)
          bar(40,0,' ? ','?');bar(44,0,' Q ','q')
          bar(0,1,' - ','-');bar(3,1,' BPM '+pad(song.bpm)+' ',null,11,0);bar(12,1,' + ','+')
          bar(16,1,' [ ','[');bar(19,1,' OCT '+oct+' ',null,14,0);bar(26,1,' ] ',']')
          bar(30,1,' < ',',');bar(33,1,' PAT '+(page+1)+'/'+song.patterns.length+' ',null,15,0);bar(42,1,' > ','.')
        }else{
          bar(0,0,' TAF / TRACKER ',null,0,14);bar(16,0,name,null,15,0)
          if(play)bar(43,0,player?' STOP ':' PLAY ',' ',0,10)
          if(save)bar(50,0,' W SAVE ','w')
          if(publish)bar(59,0,' P FM ','p',0,13)
          bar(66,0,' U UNDO ','u');bar(74,0,' Q ','q')
          bar(0,1,' - ','-');bar(3,1,' BPM '+song.bpm.toString().padStart(3)+' ',null,11,0);bar(12,1,' + ','+')
          bar(17,1,' [ ','[');bar(20,1,' OCT '+oct+' ',null,14,0);bar(27,1,' ] ',']')
          bar(32,1,' < ',',');bar(35,1,' PAT '+pad(page+1)+'/'+pad(song.patterns.length)+' ',null,15,0)
          bar(46,1,' > ','.');bar(51,1,' A ADD ','a');bar(59,1,' K COPY ','k');bar(68,1,' L PASTE ','l')
        }
        for(let i=0;i<8;i++){
          const mark=i===solo?'S':!audible(i)?'M':' '
          const label=compact?mark+voices[i].slice(0,4).padEnd(4):mark+voices[i].padStart(6)+' '
          bar(left+i*stride,2,narrow?fit(mark+voices[i],stride):label,null,i===lane?0:audible(i)?15:7,i===lane?14:audible(i)?4:0)
        }
        for(let y=0;y<h;y++){
          const r=top+y
          bar(0,y+3,' '+pad(r)+' ',null,r===row?0:r%4?8:11,r===row?11:0)
          for(let i=0;i<8;i++){
            const n=song.patterns[page][8*r+i],sel=r===row&&i===lane
            const txt=compact?' '+note(n)+' ':'  '+note(n)+'   '
            bar(left+stride*i,y+3,narrow?fit(note(n),stride):txt,null,sel?0:!audible(i)?8:n!==null?i<5?14:13:r%4?8:7,sel?11:r===row?4:0)
          }
        }
        for(let i=0;i<12;i++){
          const pitch=keys[i].toUpperCase()+note(12*(oct+1)+i)
          if(narrow){
            const x=Math.floor(i*cols/12),end=Math.floor((i+1)*cols/12)
            bar(x,rows-3,fit(pitch,end-x),keys[i],i%2?14:15,4)
          }else bar(i*(compact?4:6),rows-3,compact?pitch:' '+pitch+' ',keys[i],i%2?14:15,4)
        }
        if(!compact)bar(72,rows-3,' DEL ','delete')
        bar(0,rows-2,' F STEP '+step+' ','f',11,4)
        if(play){
          bar(11,rows-2,' T Mute ','t',muted.has(lane)?0:15,muted.has(lane)?12:4)
          bar(20,rows-2,' O Solo ','o',solo===lane?0:15,solo===lane?10:4)
          if(!compact)bar(29,rows-2,' Enter Pattern ','enter')
        }
        if(!compact){bar(45,rows-2,' R Redo ','r');bar(54,rows-2,' ? Help ','?')}
        if(narrow)bar(29,rows-2,' R ','r')
        else if(compact){bar(29,rows-2,' U Undo ','u');bar(38,rows-2,' R Redo ','r')}
        const hint=player?(player.single?'Playing pattern':'Playing song')+' / Esc stop':
          ' Arrows move   1-8 lane   Del clear   ? Help'
        if(dialog){
          s.fill(0,rows-2,cols,1,' ',{bg:4})
          bar(0,rows-2,fit(' '+title,cols),null,15,4)
        }
        bar(0,rows-1,fit(dialog?(narrow?(discard?'Discard edits? Y / Esc':'Publish on FM? Y / Esc'):dialog+'  Y / Esc'):msg||hint,cols),null,11,0)
      }
      let event
      const refresh=player?Math.max(still?250:30,Math.ceil(1000/Math.max(1,caps?.maxFPS ?? 34))):undefined
      styleBars(ui, [0,1,rows-1])
      if(pointer){pointer.flush(revision);event=await pointer.read(refresh)}
      else{ui.flush();event={key:await ui.key(refresh)}}
      if(!event)continue
      check?.()
      let cmd
      if(event.kind==='pointer'){
        if(ui.cols!==cols||ui.rows!==rows||event.revision!=null&&event.revision!==revision)continue
        if(small||dialog||event.button!==0||event.action!=='press')continue
        const {col:x,row:y}=event
        if(help){help=false;continue}
        if(x>=left&&x<left+8*stride&&y>=2&&y<3+h){
          stop();lane=Math.floor((x-left)/stride);if(y>2)row=top+y-3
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
        if(cmd==='y'&&ui.cols===cols&&ui.rows===rows){
          if(discard){
            if(!small||cols>=compactDiscard.length)return
          }else if(!small){
            try{msg=await publish(structuredClone(song))}catch{msg='FM upload unconfirmed. Check the station before retrying.'}
          }
        }
        dialog=''
        continue
      }
      if(cmd==='q'){if(!dirty)return;stop();help=false;dialog='Discard unsaved edits?';continue}
      if(small&&cmd!=='w'&&cmd!=='escape')continue
      if(help&&!small){if(cmd==='?'||cmd==='escape')help=false;continue}
      if(cmd==='?'){help=true;continue}
      if(cmd===' '||cmd==='enter'){
        if(player)stop()
        else preview(cmd==='enter')
        continue
      }
      if(cmd==='escape'){stop();continue}
      if(cmd==='w'){
        if(!save){msg='Saving unavailable';continue}
        try{await save(song);savedVersion=version;msg='Saved project and WAV'}catch{msg='Save failed. Check write access.'}
        continue
      }
      if(cmd==='p'){
        stop()
        if(!publish)msg='Set NIGHTLINE_FM_KEY before startup to publish'
        else if(!song.patterns.some(p=>p.some(n=>n!==null)))msg='Add notes before publishing'
        else dialog='Publish full song publicly on FM?'
        continue
      }
      stop()
      if(cmd==='left'||cmd==='right')lane=(lane+(cmd==='left'?7:1))%8
      if(cmd==='up'||cmd==='down')row=(row+(cmd==='up'?31:1))%32
      if(cmd==='home'||cmd==='end')row=cmd==='home'?0:31
      if(cmd==='pageup'||cmd==='pagedown')row=clamp(row+(cmd==='pageup'?-h:h),31)
      if(/^[1-8]$/.test(cmd))lane=Number(cmd)-1
      if(cmd==='['||cmd===']')oct=1+clamp(oct-1+(cmd==='['?-1:1),6)
      if(cmd===','||cmd==='.')page=clamp(page+(cmd===','?-1:1),song.patterns.length-1)
      if(cmd==='f')step=steps[(steps.indexOf(step)+1)%steps.length]
      if(play&&cmd==='t'){
        solo=-1
        if(muted.has(lane))muted.delete(lane)
        else muted.add(lane)
      }
      if(play&&cmd==='o')solo=solo===lane?-1:lane
      if(cmd==='+'||cmd==='='||cmd==='-'){
        const bpm=60+clamp(song.bpm-60+(cmd==='-'?-1:1),180)
        if(bpm!==song.bpm){edit();song.bpm=bpm}
      }
      if(cmd==='a'&&song.patterns.length<8){edit();page=song.patterns.push(pattern())-1;row=0}
      if(cmd==='k'){clipboard=song.patterns[page].slice();msg='Pattern copied'}
      if(cmd==='l'&&clipboard&&clipboard.some((n,i)=>n!==song.patterns[page][i])){edit();song.patterns[page]=clipboard.slice()}
      if(cmd==='u')restore(history,future)
      if(cmd==='r')restore(future,history)
      const pitch=cmd.length===1?keys.indexOf(cmd):-1
      if(pitch>=0||cmd==='delete'||cmd==='backspace'){
        const index=8*row+lane,value=pitch<0?null:12*(oct+1)+pitch
        if(song.patterns[page][index]!==value){edit();song.patterns[page][index]=value}
        row=(row+step)%32
      }
    }
  }finally{stop();pointer?.close()}
}
