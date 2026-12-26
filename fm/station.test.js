import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {station} from './station.js'
import {fresh,wav} from '../song.js'
import {publisher} from '../publish.js'

test('actual FM HTTP submission, replay protection, artist credit and playback',async t=>{
  const db=new DatabaseSync(':memory:')
  const fm=station(db)
  const server=createServer((req,res)=>fm.serve(req,res,req.url))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();db.close()})
  const base='http://127.0.0.1:'+server.address().port
  const send=(url,options)=>fetch(base+new URL(url).pathname,options)
  const key=fm.issue('Sysop')
  const upload=publisher(key,'Test',send)
  const song=fresh()
  song.patterns[0][0]=60
  await assert.rejects(publisher(key,'<script>',send)(song))
  await assert.rejects(upload({...song,bpm:0}))
  assert.match(await upload(song),/track 1/)
  assert.match(await upload(song),/already used/)
  assert.match(await (await fetch(base+'/fm')).text(),/Test \/ Sysop/)
  const bytes=Buffer.from(await (await fetch(base+'/fm/tracks/1')).arrayBuffer())
  assert.deepEqual(bytes,wav(song))
})
