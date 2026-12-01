import test from 'node:test'
import assert from 'node:assert/strict'
import {newAuthorization,validateState,seal,unseal,verifyChannel,uploadPilot,YT_SCOPES,PILOT_CHANNEL,EYAGENCIA_CHANNEL,VELO_CHANNEL,CURTINDO_CHANNEL,REDIRECT_URI} from '../scripts/sophia-youtube.mjs'
const settings={clientId:'test',clientSecret:'secret',key:'ab'.repeat(32)}
test('OAuth includes offline consent and PKCE; state is checked',()=>{
 const a=newAuthorization(settings),u=new URL(a.url)
 assert.equal(u.searchParams.get('redirect_uri'),REDIRECT_URI)
 assert.equal(u.searchParams.get('access_type'),'offline')
 assert.equal(u.searchParams.get('code_challenge_method'),'S256')
 assert.deepEqual(u.searchParams.get('scope').split(' '),YT_SCOPES)
 assert.ok(validateState(a.cookie,u.searchParams.get('state'),settings.key))
 assert.throws(()=>validateState(a.cookie,'other',settings.key))
})
test('stored credentials are authenticated ciphertext',()=>{
 const t=seal({refreshToken:'secret'},settings.key)
 assert.ok(!t.includes('secret'));assert.equal(unseal(t,settings.key).refreshToken,'secret')
 assert.throws(()=>unseal(t,'aa'.repeat(32)))
})
test('channel mismatch blocks all uploads',async()=>{
 let calls=0
 const fetcher=async()=>{calls++;return new Response(JSON.stringify({items:[{id:'other'}]}))}
 await assert.rejects(verifyChannel('fake',fetcher),/wrong-channel/)
 assert.equal(calls,1)
 await assert.rejects(uploadPilot({accessToken:'fake',media:Buffer.alloc(20),permit:false,fetcher}))
 assert.equal(calls,1)
})
test('resumable upload checks destination and requests public visibility',async()=>{
 const calls=[],media=Buffer.alloc(20);media.write('ftyp',4)
 const fetcher=async(url,opts)=>{
 calls.push({url,opts})
 if(calls.length===1)return new Response(JSON.stringify({items:[{id:PILOT_CHANNEL}]}))
 if(calls.length===2)return new Response('',{headers:{location:'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=fake'}})
 return new Response(JSON.stringify({id:'abc12345678',status:{privacyStatus:'public'}}))
 }
 const result=await uploadPilot({accessToken:'fake',media,permit:true,fetcher})
 assert.equal(result.privacyStatus,'public');assert.equal(calls.length,3)
 assert.equal(JSON.parse(calls[1].opts.body).status.privacyStatus,'public')
 assert.equal(calls[2].opts.method,'PUT')
})

test('EYAGENCIA OAuth binds brand to encrypted state and rejects the Porcao channel',async()=>{
 const a=newAuthorization(settings,'eyagencia'),u=new URL(a.url)
 assert.equal(unseal(a.cookie,settings.key).brand,'eyagencia')
 assert.ok(validateState(a.cookie,u.searchParams.get('state'),settings.key))
 assert.throws(()=>newAuthorization(settings,'unknown'),/unknown-brand/)
 const mock=id=>async()=>new Response(JSON.stringify({items:[{id}]}))
 await assert.rejects(verifyChannel('fake',mock(PILOT_CHANNEL),EYAGENCIA_CHANNEL),/wrong-channel/)
 const result=await verifyChannel('fake',mock(EYAGENCIA_CHANNEL),EYAGENCIA_CHANNEL)
 assert.equal(result.id,EYAGENCIA_CHANNEL)
 await assert.rejects(verifyChannel('fake',mock(EYAGENCIA_CHANNEL)),/wrong-channel/)
})

test('Velo OAuth is bound to its own channel and refuses other brands',async()=>{
 const a=newAuthorization(settings,'velo-delivery'),u=new URL(a.url)
 assert.equal(unseal(a.cookie,settings.key).brand,'velo-delivery')
 assert.ok(validateState(a.cookie,u.searchParams.get('state'),settings.key))
 const mock=id=>async()=>new Response(JSON.stringify({items:[{id}]}))
 assert.equal((await verifyChannel('fake',mock(VELO_CHANNEL),VELO_CHANNEL)).id,VELO_CHANNEL)
 await assert.rejects(verifyChannel('fake',mock(EYAGENCIA_CHANNEL),VELO_CHANNEL),/wrong-channel/)
 await assert.rejects(verifyChannel('fake',mock(PILOT_CHANNEL),VELO_CHANNEL),/wrong-channel/)
})

test('Curtindo Brasil OAuth is bound to its own channel and refuses other brands',async()=>{
 const a=newAuthorization(settings,'curtindo-brasil'),u=new URL(a.url)
 assert.equal(unseal(a.cookie,settings.key).brand,'curtindo-brasil')
 assert.ok(validateState(a.cookie,u.searchParams.get('state'),settings.key))
 const mock=id=>async()=>new Response(JSON.stringify({items:[{id}]}))
 assert.equal((await verifyChannel('fake',mock(CURTINDO_CHANNEL),CURTINDO_CHANNEL)).id,CURTINDO_CHANNEL)
 for(const id of [EYAGENCIA_CHANNEL,VELO_CHANNEL,PILOT_CHANNEL])await assert.rejects(verifyChannel('fake',mock(id),CURTINDO_CHANNEL),/wrong-channel/)
})
