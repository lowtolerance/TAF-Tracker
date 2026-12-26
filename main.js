import {TerminalSession,Disconnected} from './vendor/src/session/index.js'
import {runApp} from './vendor/src/runtime/index.js'
import {stdioTransport} from './vendor/src/transport/stdio.js'
import {readFileSync,writeFileSync,existsSync,renameSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {tracker} from './tracker.js'
import {fresh,validate,wav} from './song.js'
import {publisher} from './publish.js'

const title=process.argv[2]??'untitled'
if(!/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,31}$/.test(title))throw Error('Use a short project title without a path')
const path=title+'.tracker.json'
const song=existsSync(path)?validate(JSON.parse(readFileSync(path,'utf8'))):fresh()
if(!existsSync(path)&&existsSync(title+'.wav'))throw Error('Choose another title to protect existing WAV')
const publish=process.env.NIGHTLINE_FM_KEY?publisher(process.env.NIGHTLINE_FM_KEY,title):undefined
delete process.env.NIGHTLINE_FM_KEY
function save(song){
  for(const [file,data] of [[path,JSON.stringify(song)],[title+'.wav',wav(song)]]){
    const tmp=file+'.'+process.pid+'.tmp'
    writeFileSync(tmp,data,{flag:'wx'})
    renameSync(tmp,file)
  }
}
function play(song,done){
  const data=wav(song),dir=mkdtempSync(join(tmpdir(),'tracker-')),file=join(dir,'mix.wav')
  const [exe,...args]=process.platform==='win32'
    ?['powershell.exe','-NoProfile','-NonInteractive','-Command','(New-Object System.Media.SoundPlayer $env:TRACKER_WAV).PlaySync()']
    :process.platform==='darwin'?['afplay',file]:['ffplay','-nodisp','-autoexit',file]
  let stopped=false
  const clean=()=>rmSync(dir,{force:true,recursive:true,maxRetries:3})
  try{
    writeFileSync(file,data)
    const proc=spawn(exe,args,{stdio:'ignore',env:{...process.env,TRACKER_WAV:file}})
    proc.on('error',()=>{})
    proc.once('close',code=>{
      clean()
      if(!stopped)done(code===0?'Playback finished':'Audio unavailable. W saves WAV.')
    })
    return {kill(){stopped=true;proc.kill()}}
  }catch(e){clean();throw e}
}
const terminal=stdioTransport()
try{await runApp(new TerminalSession(terminal),tracker,{song,title,save,play,publish})}
catch(e){if(!(e instanceof Disconnected))throw e}
finally{terminal.close()}
