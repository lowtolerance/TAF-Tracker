import {createHash,randomBytes} from 'node:crypto'
import {validate,wav} from '../song.js'

const digest=key=>createHash('sha256').update(key).digest('hex')
const label=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,31}$/.test(v)

export function station(db){
  db.exec(`CREATE TABLE IF NOT EXISTS fm_grants(hash TEXT PRIMARY KEY, artist TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS fm_tracks(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, artist TEXT, audio BLOB);`)
  function issue(artist){
    if(!label(artist))throw Error('Use a short artist name')
    const key=randomBytes(24).toString('hex')
    db.prepare('DELETE FROM fm_grants WHERE expires<=?').run(Date.now())
    db.prepare('INSERT INTO fm_grants VALUES(?,?,?)').run(digest(key),artist,Date.now()+3600000)
    return key
  }
  async function serve(req,res,path){
    const reply=(code,body='',type='text/plain')=>{
      res.writeHead(code,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff',
        'content-security-policy':"default-src 'none'; media-src 'self'; frame-ancestors 'none'"})
      res.end(body)
    }
    try{
      if(req.method==='GET'&&path==='/fm'){
        const list=db.prepare('SELECT id,title,artist FROM fm_tracks ORDER BY id DESC LIMIT 50').all()
        return reply(200,'<!doctype html><meta name="viewport" content="width=device-width"><title>Nightline FM</title><h1>Nightline FM</h1><h2>Caller tracks</h2>'+
          (list.map(t=>'<h3>'+t.title+' / '+t.artist+'</h3><audio controls preload="none" src="/fm/tracks/'+t.id+'"></audio>').join('')||'No tracks yet.'),'text/html; charset=utf-8')
      }
      if(req.method==='GET'&&/^\/fm\/tracks\/\d+$/.test(path)){
        const t=db.prepare('SELECT audio FROM fm_tracks WHERE id=?').get(Number(path.split('/').pop()))
        return t?reply(200,t.audio,'audio/wav'):reply(404)
      }
      if(req.method!=='POST'||path!=='/fm/tracks')return reply(404)
      const key=/^Bearer ([a-f0-9]{48})$/.exec(req.headers.authorization||'')?.[1]
      const hash=key&&digest(key)
      const grant=hash&&db.prepare('SELECT artist FROM fm_grants WHERE hash=? AND expires>?').get(hash,Date.now())
      if(!grant)return reply(403)
      let size=0
      const chunks=[]
      for await(const chunk of req){
        size+=chunk.length
        if(size>16384)return reply(413)
        chunks.push(chunk)
      }
      const {title,song}=JSON.parse(Buffer.concat(chunks))
      if(!label(title)||!validate(song).patterns.some(p=>p.some(n=>n!==null)))return reply(400)
      const audio=wav(song)
      db.exec('BEGIN IMMEDIATE')
      try{
        if(!db.prepare('DELETE FROM fm_grants WHERE hash=? AND expires>?').run(hash,Date.now()).changes){
          db.exec('ROLLBACK');return reply(403)
        }
        const id=db.prepare('INSERT INTO fm_tracks(title,artist,audio) VALUES(?,?,?)').run(title,grant.artist,audio).lastInsertRowid
        db.exec('COMMIT')
        return reply(201,JSON.stringify({id}),'application/json')
      }catch(e){db.exec('ROLLBACK');throw e}
    }catch{reply(400)}
  }
  return {serve,issue}
}
