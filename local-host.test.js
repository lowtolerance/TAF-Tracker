import test from 'node:test'
import assert from 'node:assert/strict'
import {PassThrough,Writable} from 'node:stream'
import {launch,options} from './local-host.js'

test('W10.9 local launcher preserves positional arguments and explicit modes',()=>{
  assert.deepEqual(options(['one','--detect','two','--','--ansi']).args,['one','two','--ansi'])
  assert.throws(()=>options(['--detect','--ansi']))
})
for(const mode of ['ansi','passive','detect'])test('W10.9 local '+mode+' single reader and cleanup',async t=>{
  const term=process.env.TERM
  t.after(()=>{if(term===undefined)delete process.env.TERM;else process.env.TERM=term})
  process.env.TERM='xterm-256color'
  const input=Object.assign(new PassThrough(),{isTTY:true,setRawMode(on){this.isRaw=on}})
  let bytes='',queries=0,report
  const da='\x1b[?62;4c'
  const output=Object.assign(new Writable({write(chunk,enc,done){
    const packet=chunk.toString('latin1')
    bytes+=packet
    if(packet.includes('\x1b[c')){
      queries++
      const reply=queries===1?'x'+da:'\x1b[6;16;8t\x1b[?1006;2$y'+da
      queueMicrotask(()=>input.write(reply))
    }
    done()
  }}),{isTTY:true,columns:80,rows:25})
  const flags=options(['--keyboard-only','--client-report',...(mode==='passive'?[]:['--'+mode])])
  await launch(async ui=>{
    const caps=ui.capabilities
    assert.equal(caps.pointer,false)
    assert.equal(caps.drag,false)
    assert.equal(caps.audio.supported,false)
    assert.equal(caps.client,undefined)
    if(mode==='ansi')assert.equal(caps.encoding,'cp437')
    assert.equal(input.listenerCount('data'),1)
    if(mode!=='detect')input.write('x')
    assert.equal((await ui.key(2000))?.ch,'x')
    ui.screen.put(0,0,'private-test-content')
    ui.flush()
  },{},flags,{input,output,log:s=>{report=JSON.parse(s)}})
  assert.equal(input.listenerCount('data'),0)
  assert.equal(input.isRaw,false)
  assert.equal(queries,mode==='detect'?2:0)
  assert.doesNotMatch(JSON.stringify(report),/private-test-content|u001b/)
  assert.equal(report.state,'open')
  assert.ok(report.effective.maxFPS>0)
  assert.equal(report.effective.pointerMode,'none')
  assert.equal(report.negotiation.status,mode==='detect'?'complete':'passive')
  assert.doesNotMatch(bytes,/\x1b\[\?100[02]h|\x1b\]52;|SyncTERM:/)
  input.destroy()
})

test('W10.9 pointer mode is released before publishing the last active report',async t=>{
  const term=process.env.TERM
  t.after(()=>{if(term===undefined)delete process.env.TERM;else process.env.TERM=term})
  process.env.TERM='xterm-256color'
  const input=Object.assign(new PassThrough(),{isTTY:true,setRawMode(on){this.isRaw=on}})
  let bytes='',report
  const output=Object.assign(new Writable({write(chunk,enc,done){
    bytes+=chunk.toString('latin1')
    done()
  }}),{isTTY:true,columns:80,rows:25})
  await launch(async ui=>{
    assert.equal(ui.capabilities.pointer,true)
    const pointer=ui.openPointer()
    try{
      pointer.flush(1)
      input.write('\x1b[<0;4;3M')
      const click=await pointer.read(1000)
      assert.equal(click.action,'press')
      assert.equal(click.col,3)
      assert.equal(click.row,2)
    }finally{pointer.close()}
  },{},options(['--client-report']),{input,output,log:s=>{
    assert.equal(input.isRaw,false)
    assert.ok(bytes.includes('\x1b[?1000h'))
    assert.ok(bytes.lastIndexOf('\x1b[?1000l')>bytes.lastIndexOf('\x1b[?1000h'))
    report=JSON.parse(s)
  }})
  assert.equal(report.state,'open')
  assert.equal(report.effective.pointerMode,'sgr')
  assert.equal(input.listenerCount('data'),0)
  input.destroy()
})

test('classic link budget, reduced motion and split APC replies share one reader',async()=>{
  for(const value of ['','0','-1','0.5','9007199254740992','1e4'])
    assert.throws(()=>options(['--bytes-per-second='+value]))
  assert.throws(()=>options(['--bytes-per-second=6','--bytes-per-second=8']))
  assert.deepEqual(options(['--','--bytes-per-second=7']).args,['--bytes-per-second=7'])
  const input=new PassThrough(),output=new PassThrough()
  let bytes=''
  output.on('data',chunk=>{bytes+=chunk.toString('latin1')})
  await launch(async ui=>{
    assert.equal(ui.capabilities.reducedMotion,true)
    assert.equal(ui.capabilities.pointer,false)
    ui.screen.put(0,0,'Test on an explicitly constrained connection')
    ui.flush()
    assert.equal(ui.capabilities.maxFPS,1)
    input.write('\x1b_Sync')
    input.write('TERM:C;L;ignored\x1b')
    input.write('\\q')
    assert.equal((await ui.key(500))?.ch,'q')
    assert.equal(input.listenerCount('data'),1)
  },{},options(['--ansi','--bytes-per-second=1','--reduced-motion']),{input,output})
  assert.doesNotMatch(bytes,/SyncTERM:|\x1b\[c|\x1b\[\?100[02]h/)
  assert.equal(input.listenerCount('data'),0)
  input.destroy()
  output.destroy()
})
