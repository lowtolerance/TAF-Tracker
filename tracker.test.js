import {test} from 'node:test'
import assert from 'node:assert/strict'
import {TerminalSession} from './vendor/src/session/index.js'
import {MemoryTransport} from './vendor/src/transport/memory.js'
import {makeCaps} from './vendor/src/term/caps.js'
import {runApp} from './vendor/src/runtime/index.js'
import {tracker} from './tracker.js'
import {fresh,validate,wav} from './song.js'

test('TAF keyboard, SGR clicks, pattern copy, undo, save and explicit publish',async()=>{
  const wire=new MemoryTransport({caps:makeCaps('modern',{mouse:'sgr'}),capacity:100})
  const session=new TerminalSession(wire)
  const song=fresh()
  let saved,posted=0
  try{
    const task=runApp(session,tracker,{song,save:s=>saved=structuredClone(s),publish:()=>{posted++;return 'Published'}})
    for(const keys of ['z','\x1b[<0;17;6M','\x1b[<0;8;23M','kalu','l','p','n','p','y','wq']){
      wire.send(Buffer.from(keys))
      await new Promise(resolve=>setImmediate(resolve))
    }
    await task
    assert.equal(posted,1)
    assert.equal(saved.patterns[0][0],60)
    assert.equal(saved.patterns[0][17],61)
    assert.deepEqual(saved.patterns[1],saved.patterns[0])
  }finally{session.close()}
})
test('render length, rate, silent rows, all voices and bad imports',()=>{
  const song=fresh()
  assert.equal(wav(song).length,44+4*22050*2)
  assert.ok(wav(song).subarray(44).every(n=>n===0))
  for(let i=0;i<8;i++){
    song.patterns[0].fill(null)
    song.patterns[0][i]=60
    assert.ok(wav(song).subarray(44).some(Boolean))
  }
  song.patterns[0][0]=999
  assert.throws(()=>validate(song))
})

import {Screen} from './vendor/src/term/screen.js'
test('classic edit-only view hides ungranted actions and fits its title',async()=>{
  const screen=new Screen(80,25)
  await tracker({screen,cols:80,rows:25,flush(){},capabilities:{pointer:false,encoding:'cp437'},
    services:{title:'界 tracker'},key(){
      const text=screen.ch.join('')
      assert.doesNotMatch(text,/ PLAY | P FM /)
      assert.ok(text.includes('? tracker'))
      return {name:'char',ch:'q'}
    }})
})
test('reduced motion keeps the editing row and honors one fps during playback',async t=>{
  t.mock.timers.enable({apis:['Date'],now:0})
  const screen=new Screen(80,25)
  let i=0,killed=false
  await tracker({screen,cols:80,rows:25,flush(){},capabilities:{reducedMotion:true,maxFPS:1,pointer:false},
    services:{play:()=>({kill(){killed=true}})},key(ms){
      if(i++===0)return {name:'char',ch:' '}
      assert.equal(ms,1000)
      if(i===2){t.mock.timers.tick(1000);return null}
      assert.equal(screen.bg[3*80],11)
      return {name:'char',ch:'q'}
    }})
  assert.ok(killed)
})

async function rehearse(services,inputs,{cols=48,rows=14,inspect=()=>{},...extra}={}){
  const screen=new Screen(cols,rows)
  let n=0
  await tracker({screen,cols,rows,flush(){},capabilities:{encoding:'cp437',pointer:false},
    services,key(ms){
      const action=inputs[n++]
      assert.ok(action,'unexpected read, frame '+n)
      inspect(screen,action,n,ms)
      return action.length===1?{name:'char',ch:action}:{name:action}
    },...extra})
  assert.equal(n,inputs.length)
}

test('compact CP437 grid, help, row step, undo, redo and saved revision',async()=>{
  const song=fresh()
  let saved
  await rehearse({song,save:s=>saved=structuredClone(s)},
    ['?','escape','8','f','z','s','u','r','w','u','r','q'],{
      inspect(screen,action,n){
        const text=screen.ch.join('')
        if(n===1){assert.match(text,/HAT/);assert.match(text,/MB-4/)}
        if(n===2)assert.match(text,/F step 1\/2\/4\/8\/0/)
        if(n===11)assert.match(text,/\*untitled/)
        if(action==='q')assert.doesNotMatch(text,/\*untitled/)
      }})
  assert.equal(saved.patterns[0][7],60)
  assert.equal(saved.patterns[0][2*8+7],61)
  assert.deepEqual(song,saved)
})

test('new edit after undo clears redo, no-op edits keep the save point',async()=>{
  const song=fresh()
  await rehearse({song,save(){}},['delete','z','u','s','r','w','u','d','q','y'])
  assert.equal(song.patterns[0][8],63)
  await rehearse({song:fresh()},['delete','q'])
})

test('pattern preview and monitor settings never change saved or published data',async()=>{
  const song=fresh(),runs=[],snapshots=[]
  song.patterns[0][0]=60
  song.patterns.push(Array(256).fill(null))
  song.patterns[1][0]=62
  song.patterns[1][1]=64
  const original=structuredClone(song)
  await rehearse({song,play(s,done){
    const run={song:s,done,stopped:false};runs.push(run)
    return {kill(){run.stopped=true}}
  },save:s=>snapshots.push(structuredClone(s)),publish:s=>snapshots.push(s)},
  ['.','t','enter','escape','o',' ','escape','o','t',' ','escape','w','p','y','q'],{
    inspect(screen,action,n){
      if(n===7)runs[0].done('stale')
      if(n===14)assert.match(screen.ch.join(''),/Publish full song publicly/)
    }})
  assert.equal(runs[0].song.patterns.length,1)
  assert.deepEqual(runs[0].song.patterns[0].slice(0,2),[null,64])
  assert.deepEqual(runs[1].song.patterns[1].slice(0,2),[62,null])
  assert.deepEqual(runs[2].song,original)
  assert.ok(runs.every(r=>r.stopped))
  assert.deepEqual(snapshots,[original,original])
  assert.deepEqual(song,original)
})

test('compact pointer selects last lane and pitch, ignores a stale edit after resize',async()=>{
  const screen=new Screen(48,14),song=fresh()
  let count=0,rev,closed=false
  const pointer={flush(r){rev=r},close(){closed=true},read(){
    const click=(col,row,revision=rev)=>({kind:'pointer',action:'press',button:0,col,row,revision})
    if(++count===1)return click(42,4)
    if(count===2){screen.resize(50,14);return click(0,11)}
    if(count===3)return click(47,11)
    assert.ok(count<=5)
    return {key:{name:'char',ch:count===4?'w':'q'}}
  }}
  await tracker({screen,get cols(){return screen.cols},rows:14,capabilities:{pointer:true},
    openPointer:()=>pointer,services:{song,save(){}}})
  assert.equal(song.patterns[0][15],71)
  assert.equal(song.patterns[0].filter(v=>v!==null).length,1)
  assert.ok(closed)
})

test('revoked service stops a pending audition without saving',async()=>{
  let revoked=false,stopped=false,saved=false
  await assert.rejects(rehearse({play:()=>({kill(){stopped=true}}),save(){saved=true},
    check(){if(revoked)throw Error('revoked')}},[' ','w'],{
    inspect(screen,action){if(action==='w')revoked=true}
  }),/revoked/)
  assert.ok(stopped)
  assert.equal(saved,false)
})

test('narrow CP437 session retains step and edit across terminal resize',async()=>{
  const wire=new MemoryTransport({cols:48,rows:14,caps:makeCaps('ansi'),capacity:100})
  const session=new TerminalSession(wire)
  const song=fresh()
  let saved
  try{
    const task=runApp(session,tracker,{song,save:s=>saved=structuredClone(s)})
    wire.send(Buffer.from('ffffz'))
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(song.patterns[0][0],60)
    wire.resize(80,25)
    wire.send(Buffer.from('2xwq'))
    await task
    assert.deepEqual(saved.patterns[0].slice(0,2),[60,62])
    const output=Buffer.concat(wire.take()).toString('latin1')
    assert.doesNotMatch(output,/\x1b\[\?100[02]h/)
  }finally{session.close()}
})

test('after shrinking the terminal, save or confirm discard without publishing a hidden prompt',async()=>{
  for(const discard of [true,false]){
    const screen=new Screen(80,25)
    const inputs=['z','p','resize','y','q',...(discard?['y']:['escape','w','q'])]
    let saved,published=false,confirmed=false
    await tracker({screen,get cols(){return screen.cols},get rows(){return screen.rows},flush(){},
      capabilities:{encoding:'cp437',pointer:false},
      services:{save:s=>saved=structuredClone(s),publish(){published=true}},
      key(){
        const key=inputs.shift(),text=screen.ch.join('')
        assert.ok(key,'unexpected extra input')
        if(key==='resize'){
          assert.match(text,/Publish full song/)
          screen.resize(40,12)
          return {name:'resize'}
        }
        if(key==='y'&&text.includes('Discard? Y/Esc'))confirmed=true
        if(key==='w')assert.match(text,/W save/)
        return key==='escape'?{name:key}:{name:'char',ch:key}
      }})
    assert.equal(inputs.length,0)
    assert.equal(confirmed,discard)
    assert.equal(published,false)
    if(discard)assert.equal(saved,undefined)
    else assert.equal(saved.patterns[0][0],60)
  }
})

test('phone grid keeps lane eight and save accessible at 32 to 47 columns',async()=>{
  for(const cols of [32,36,40,47]){
    let saved
    await rehearse({save:s=>saved=structuredClone(s)},['8','z','w','q'],{
      cols,rows:14,inspect(screen,action){
        if(action==='w')assert.match(screen.ch.slice(3*cols,4*cols).join(''),/C-4/)
      }
    })
    assert.equal(saved.patterns[0][7],60)
  }
})
