// The terminal owner negotiates before the app gets a reader. Never forward
// detection or the host report through a door, file service or network client.
import {makeCaps} from './vendor/src/term/caps.js'
import {openLocalSession,clientDiagnostics} from './vendor/src/term/client.js'
import {stdioTransport} from './vendor/src/transport/stdio.js'
import {Disconnected} from './vendor/src/session/index.js'
import {runApp} from './vendor/src/runtime/index.js'

export function options(argv) {
  const args=[],flags=new Set()
  let literal=false
  for(const arg of argv){
    if(!literal && arg==='--'){literal=true;continue}
    if(!literal && ['--ansi','--detect','--keyboard-only','--client-report'].includes(arg)) flags.add(arg)
    else args.push(arg)
  }
  if(flags.has('--ansi') && flags.has('--detect')) throw Error('Choose --ansi or --detect')
  return {args,ansi:flags.has('--ansi'),detect:flags.has('--detect'),
    keys:flags.has('--keyboard-only'),report:flags.has('--client-report')}
}

export async function launch(app,services,settings,{interrupt=true,input,output,log=console.error}={}){
  const {ansi,detect,keys,report}=settings
  const wire=stdioTransport({interrupt,input,output,caps:ansi?makeCaps('ansi'):undefined})
  let session
  try{
    session=await openLocalSession(wire,{detect,mouse:keys||ansi?'none':undefined,diagnostics:report})
    return await runApp(session,app,services)
  }catch(error){
    if(!(error instanceof Disconnected))throw error
  }finally{
    // Sample the effective session while it can still render. Close the
    // terminal before writing anything to the diagnostic stream.
    let snapshot
    try{
      if(report&&session)snapshot=clientDiagnostics(session)
    }finally{
      try{session?.close()}finally{wire.close()}
    }
    if(snapshot)log(JSON.stringify(snapshot))
  }
}
