// The launcher offers RBI to a terminal that names it, and to nobody else.
import test from 'node:test'
import assert from 'node:assert/strict'
import {PassThrough,Writable} from 'node:stream'
import {launch,options} from './local-host.js'

async function visit(argv,version){
  const term=process.env.TERM
  process.env.TERM='xterm-256color'
  const input=Object.assign(new PassThrough(),{isTTY:true,setRawMode(on){this.isRaw=on}})
  let wire='',report
  const reply=s=>queueMicrotask(()=>input.write(Buffer.from(s,'latin1')))
  const output=Object.assign(new Writable({write(chunk,enc,done){
    const packet=chunk.toString('latin1')
    wire+=packet
    if(packet.includes('\x1b[>'))reply('\x1bP>|'+version+'\x1b\\')
    if(packet.includes('\x1b[c'))reply('\x1b[?62;4;22c')
    const setup=/\x1b_RBI1;S;(\d+);0;\d+;0;/.exec(packet)
    if(setup)reply('\x1b_RBI1;A;'+setup[1]+';0\x1b\\')
    done()
  }}),{isTTY:true,columns:80,rows:25})
  try{
    await launch(async ui=>{
      ui.screen.put(0,0,'Hello')
      ui.flush()
      assert.equal(await ui.key(60),null,'a reply never becomes a key')
      ui.screen.put(0,1,'Again')
      ui.flush()
    },{},options(['--client-report',...argv]),{input,output,log:s=>{report=JSON.parse(s)}})
  }finally{
    if(term===undefined)delete process.env.TERM;else process.env.TERM=term
    input.destroy()
  }
  return {wire,report}
}
const relay='TAF Relay Native IDX1 RBI1'

test('RBI draws the app for a terminal that supports it, and cleans up',async()=>{
  const {wire,report}=await visit(['--detect'],relay)
  assert.equal(report.effective.activeGraphics,'rbi')
  assert.equal(report.effective.scene.frames,2)
  assert.equal(report.effective.scene.resets,0)
  assert.match(wire,/Hello/,'text comes first')
  assert.match(wire,/\x1b_RBI1;F;\d+;2;/)
  assert.match(wire,/\x1b_RBI1;E;\d+\x1b\\/)
})
test('RBI stays away without support, without detection and on request',async()=>{
  for(const [argv,version] of [[['--detect'],'xterm(390)'],[['--detect','--no-rbi'],relay],[[],relay]]){
    const {wire}=await visit(argv,version)
    assert.match(wire,/Hello/)
    assert.doesNotMatch(wire,/RBI1/)
  }
})
