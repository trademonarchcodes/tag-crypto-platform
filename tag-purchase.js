(async()=>{
'use strict';
const $=id=>document.getElementById(id),db=window.tagSupabase;
let session=null,priceUsd=0,priceSol=0,saleEnabled=false,testMode=false;
const methods={aptos_usdt:{asset:'USDT',network:'aptos',label:'USDT · Aptos network'},sol_sol:{asset:'SOL',network:'solana',label:'SOL · Solana network'},sol_usdt:{asset:'USDT',network:'solana',label:'USDT · Solana network'}};
const round6=n=>Math.round((n+Number.EPSILON)*1e6)/1e6;
async function copyAddress(b){const t=$(b.dataset.copyAddress),s=$('address-copy-status');if(!t||!s)return;try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(t.textContent.trim());else{const x=document.createElement('textarea');x.value=t.textContent.trim();x.style.position='fixed';x.style.opacity='0';document.body.append(x);x.select();const ok=document.execCommand('copy');x.remove();if(!ok)throw Error();}const old=b.innerHTML;b.classList.add('copied');b.textContent='✓ Address copied';s.textContent='Address copied. Confirm the asset and network before sending.';setTimeout(()=>{b.innerHTML=old;b.classList.remove('copied')},2200);}catch{s.textContent='Copy failed. Press and hold the address to copy it.';}}
function selected(){return methods[$('tag-payment-method')?.value||'aptos_usdt'];}
function updateMethod(){const key=$('tag-payment-method')?.value||'aptos_usdt',m=methods[key];document.querySelectorAll('[data-payment-address]').forEach(el=>el.hidden=el.dataset.paymentAddress!==key);const label=$('selected-payment-method');if(label)label.textContent=m.label;const amount=$('manual-payment-amount');if(amount)amount.placeholder='Total '+m.asset+' sent (including 1% fee)';const price=$('member-tag-price');if(price)price.textContent=m.asset==='SOL'?' '+priceSol.toFixed(9)+' SOL per TAG':'$'+priceUsd.toFixed(2)+' USDT per TAG';const updated=$('member-tag-price-updated');if(updated)updated.textContent=m.asset==='SOL'?'SOL · Solana network':'USDT · '+(m.network==='aptos'?'Aptos':'Solana')+' network';}
try{
 if(!db)throw Error('Secure account service is unavailable. Refresh and try again.');
 const {data:{session:s},error:se}=await db.auth.getSession();if(se)throw se;if(!s){location.replace('login.html');return;}session=s;
 document.querySelectorAll('[data-copy-address]').forEach(b=>b.addEventListener('click',()=>copyAddress(b)));
 const {data:settings,error}=await db.from('token_settings').select('price_usd_per_tag,price_sol_per_tag,sale_enabled').eq('setting_key','current').single();if(error)throw error;
 priceUsd=Number(settings.price_usd_per_tag||0);priceSol=Number(settings.price_sol_per_tag||0);saleEnabled=!!settings.sale_enabled;if(!priceUsd||!priceSol)throw Error('TAG USDT and SOL pricing must both be configured.');
 const {data:testAllowed,error:te}=await db.rpc('can_run_internal_payment_test');if(te)throw te;testMode=testAllowed===true;
 $('tag-payment-method')?.addEventListener('change',updateMethod);updateMethod();
 const form=$('manual-proof-form'),note=$('manual-proof-status'),submit=$('manual-proof-submit'),file=$('manual-payment-proof');
 if(testMode){note.textContent='Internal test account: simulated purchases only. Receipt upload is optional; no real payment will be made.';file.required=false;file.disabled=false;}
 if(!saleEnabled&&!testMode){note.textContent='Purchases are temporarily paused. Do not send funds.';submit.disabled=true;}
 form?.addEventListener('submit',async e=>{
  e.preventDefault();if(!saleEnabled&&!testMode){note.textContent='Purchases are paused. Do not send funds.';return;}
  const m=selected(),totalInput=Number($('manual-payment-amount').value),receipt=file.files?.[0];if(!Number.isFinite(totalInput)||totalInput<=0){note.textContent='Enter the exact total amount sent.';return;}
  const total=round6(totalInput),principal=round6(total/1.01),fee=round6(principal*.01),calculated=round6(principal+fee);
  if(Math.abs(calculated-total)>0.000001){note.textContent='Enter the exact total including the 1% fee, rounded to 6 decimal places.';return;}
  const unitPrice=m.asset==='SOL'?priceSol:priceUsd,tokens=Number((principal/unitPrice).toFixed(9));if(tokens<=0){note.textContent='The amount is too small to allocate TAG.';return;}
  let path=null;
  if(!testMode){
   const byExt={jpg:{mime:'image/jpeg',ext:'jpg',aliases:['image/jpeg','image/jpg']},jpeg:{mime:'image/jpeg',ext:'jpg',aliases:['image/jpeg','image/jpg']},png:{mime:'image/png',ext:'png',aliases:['image/png']},webp:{mime:'image/webp',ext:'webp',aliases:['image/webp']},heic:{mime:'image/heic',ext:'heic',aliases:['image/heic','image/heic-sequence','image/heic-sequence']},heif:{mime:'image/heif',ext:'heif',aliases:['image/heif','image/heif-sequence']},avif:{mime:'image/avif',ext:'avif',aliases:['image/avif']},pdf:{mime:'application/pdf',ext:'pdf',aliases:['application/pdf']}};
   const originalExt=receipt?.name?.split('.').pop()?.toLowerCase()||'',mimeType=(receipt?.type||'').toLowerCase(),byMime=Object.values(byExt).find(v=>v.aliases.includes(mimeType)),allowed=byExt[originalExt]||((!originalExt||mimeType==='application/octet-stream')?byMime:null);
   if(!receipt||!allowed||receipt.size<=0||receipt.size>5242880||(mimeType&&mimeType!=='application/octet-stream'&&!allowed.aliases.includes(mimeType))){note.textContent='Unsupported receipt format. Upload JPG, PNG, WEBP, HEIC, HEIF, AVIF or PDF, up to 5 MB. If the file came from WhatsApp, save it to your phone first and select the saved file.';return;}
   submit.disabled=true;note.textContent='Uploading receipt securely…';
   try{path=session.user.id+'/'+crypto.randomUUID()+'.'+allowed.ext;const up=await db.storage.from('payment-proofs').upload(path,receipt,{contentType:allowed.mime,cacheControl:'3600',upsert:false});if(up.error)throw up.error;}
   catch(err){submit.disabled=false;note.textContent='Receipt upload failed: '+(err.message||'Please try again.');return;}
  }else{submit.disabled=true;note.textContent='Submitting simulated test purchase…';}
  try{
   const {data:pr,error:pe}=await db.from('token_settings').select('price_usd_per_tag,price_sol_per_tag').eq('setting_key','current').single();if(pe)throw pe;
   const payload={user_id:session.user.id,payment_method:testMode?'simulated_test':'crypto_transfer',network:testMode?'aptos':m.network,payment_asset:testMode?'USDT':m.asset,amount:principal,fee_percent:1,fee_amount:fee,total_amount:total,price_usd_per_tag:pr.price_usd_per_tag,price_sol_per_tag:pr.price_sol_per_tag,requested_tag_amount:tokens,token_amount:null,is_simulated:testMode,status:'pending',proof_path:path,manual_admin_verified:false};
   const {data:req,error}=await db.from('purchase_requests').insert(payload).select('id').single();if(error)throw error;
   form.reset();updateMethod();if(testMode){file.disabled=false;file.required=false;}
   note.textContent=testMode?'Simulated test purchase submitted for admin review. No funds were transferred. Reference: '+req.id:m.label+' payment submitted. Awaiting administrator verification. TAG will only be credited after the incoming transfer is confirmed. Reference: '+req.id;
  }catch(err){if(path)await db.storage.from('payment-proofs').remove([path]);note.textContent=err.message||'Could not submit purchase. Please try again.';}
  finally{submit.disabled=false;}
 });
 if(!saleEnabled&&!testMode){const n=$('member-notice');if(n)n.textContent='Purchases are temporarily paused. Do not send funds.';}
}catch(err){console.error('[TAG payment]',err);const n=$('manual-proof-status')||$('page-message');if(n)n.textContent=err.message||'Could not load payment information.';}
})();