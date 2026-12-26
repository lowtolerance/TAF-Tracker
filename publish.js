export function publisher(key,title,send=fetch){
  if(!/^[a-f0-9]{48}$/.test(key))throw Error('Invalid FM key')
  return async song=>{
    const res=await send('https://nightlinebbs.com/fm/tracks',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{authorization:'Bearer '+key,'content-type':'application/json'},
      body:JSON.stringify({title,song})
    })
    if(res.status===403)return 'FM key expired, invalid or already used'
    if(res.status!==201)throw Error('Upload failed')
    const {id}=await res.json()
    if(!Number.isSafeInteger(id))throw Error('Missing receipt')
    return 'Published on Nightline FM / track '+id
  }
}
