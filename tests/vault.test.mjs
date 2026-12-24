import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePrompt,mediaPath,imageType,versions,Invalid} from '../lib/validation.mjs';
import {variables,fillPrompt,imagesOf,pathOf,mediaSrc,patchFavorite} from '../lib/client.mjs';
import {checkPasscode,makeSession,isAuthed,guard,cookie,sameOrigin} from '../lib/auth.js';
process.env.SUPABASE_URL='https://test.supabase.co';
process.env.SUPABASE_SECRET_KEY='test-key';
process.env.VAULT_PASSCODE='strong-test-pass';
const base={title:'  My prompt  ',type:'image',prompt_text:'Create [subject] in {style}',tags:['art','art'],image_urls:['vault:abc.png'],is_favorite:true,collection:'Art / Portraits'};
test('favorite and folder survive validation; tags deduplicate',()=>{const result=validatePrompt(base);assert.equal(result.is_favorite,true);assert.equal(result.collection,'Art/Portraits');assert.deepEqual(result.tags,['art']);assert.equal(result.result_image_url,'vault:abc.png');});
test('legacy uploaded image URLs normalize and cannot point to another host',()=>{assert.equal(mediaPath('https://test.supabase.co/storage/v1/object/public/prompt-images/test.webp'),'test.webp');assert.equal(mediaPath('https://evil.test/storage/v1/object/public/prompt-images/test.webp'),'');assert.equal(mediaPath('vault:../test.webp'),'');});
test('reject invalid data, oversized image counts and unsafe links',()=>{for(const change of [{type:'invalid'},{title:' '},{tags:'wrong'},{image_urls:Array(6).fill('vault:x.png')},{video_url:'javascript:alert(1)'},{image_urls:['https://external.com/image.png']}])assert.throws(()=>validatePrompt({...base,...change}),Invalid);});
test('upload validates magic bytes instead of supplied filename',()=>{assert.deepEqual(imageType(Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0])),['image/png','png']);assert.equal(imageType(Buffer.from('<svg onload="bad">')),null);});
test('prompt builder preserves blank and unprovided values',()=>{assert.deepEqual(variables('[subject] {style} [subject]'),['subject','style']);assert.equal(fillPrompt('[subject] {style}',{subject:'cat',style:''}),'cat {style}');});
test('legacy image cards and new storage paths work',()=>{assert.deepEqual(imagesOf({image_urls:[],result_image_url:'old'}),['old']);assert.equal(pathOf('vault:abc.png'),'abc.png');assert.equal(mediaSrc('vault:abc.png'),'/api/media?path=abc.png');});
test('backup revision validation retains date, rejects excess revisions',()=>{const result=versions([{...base,saved_at:'2020-01-01T00:00:00Z'}]);assert.equal(result[0].saved_at,'2020-01-01T00:00:00Z');assert.throws(()=>versions(Array(101).fill(base)),Invalid);});
test('session accepts matching passcode, rejects tampered and expired credentials',()=>{assert.equal(checkPasscode('strong-test-pass'),true);assert.equal(checkPasscode('wrong'),false);const token=makeSession(60);const req=v=>new Request('https://example.com/api/prompts',{headers:{cookie:'vault_session_v2='+v}});assert.equal(isAuthed(req(token)),true);assert.equal(isAuthed(req(token+'a')),false);assert.equal(isAuthed(req(makeSession(-1))),false);assert.equal(guard(req('bad')).status,401);assert.match(cookie(token,60),/HttpOnly; SameSite=Strict/);});
test('reject cross-origin mutations',()=>{assert.equal(sameOrigin(new Request('https://example.com/api/prompts',{method:'POST',headers:{origin:'https://other.test'}})),false);assert.equal(sameOrigin(new Request('https://example.com/api/prompts',{method:'POST',headers:{origin:'https://example.com'}})),true);});


test('favorite patch updates only the selected row and preserves server revision timestamp',()=>{
 const first={id:'one',is_favorite:false,updated_at:'old',title:'First'},second={id:'two',is_favorite:false};
 const optimistic=[first,second].map(row=>patchFavorite(row,'one',true));
 assert.equal(optimistic[0].is_favorite,true);
 assert.equal(optimistic[0].updated_at,'old');
 assert.strictEqual(optimistic[1],second);
 const saved=patchFavorite(optimistic[0],'one',true,'new');
 assert.equal(saved.updated_at,'new');
 assert.deepEqual(patchFavorite(optimistic[0],'one',false),first);
});
test('source links accept any HTTP website and preserve the legacy database column',()=>{
 assert.equal(validatePrompt({...base,video_url:'https://example.com/source'}).video_url,'https://example.com/source');
 assert.equal(validatePrompt({...base,video_url:''}).video_url,null);
 assert.throws(()=>validatePrompt({...base,video_url:'javascript:alert(1)'}),Invalid);
});

import {fitDimensions,prepareImage,IMAGE_LIMIT} from '../lib/image-compression.mjs';
test('mobile compression preserves aspect ratio and never upscales',()=>{assert.deepEqual(fitDimensions(4000,2000,2000),{width:2000,height:1000});assert.deepEqual(fitDimensions(400,800,2560),{width:400,height:800});assert.deepEqual(fitDimensions(100,10000,100),{width:1,height:100});});
test('compression is opt-in, leaves small files untouched, rejects oversized animated GIF',async()=>{const small={size:IMAGE_LIMIT,type:'image/png'};assert.strictEqual(await prepareImage(small,true),small);await assert.rejects(()=>prepareImage({size:IMAGE_LIMIT+1,type:'image/jpeg'},false),/Enable local compression/);await assert.rejects(()=>prepareImage({size:IMAGE_LIMIT+1,type:'image/gif'},true),/GIF/);});
