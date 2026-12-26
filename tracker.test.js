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
