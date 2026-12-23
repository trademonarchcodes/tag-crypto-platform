(async()=>{
'use strict';
const $=id=>document.getElementById(id),db=window.tagSupabase;
let session=null,priceUsd=0,saleEnabled=false,testMode=false;
async function copyAddress(b){const t=$(b.dataset.copyAddress),s=$('address-copy-status');if(!t||!s)return;try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(t.textContent.trim());else{const x=document.createElement('textarea');x.value=t.textContent.trim();x.style.position='fixed';x.style.opacity='0';document.body.append(x);x.select();const ok=document.execCommand('copy');x.remove();if(!ok)throw Error();}const old=b.textContent;b.textContent='✓ Address copied';s.textContent='Aptos receiving address copied. Confirm the Aptos network before sending.';setTimeout(()=>b.textContent=old,2200);}catch{s.textContent='Copy failed. Press and hold the address to copy it.';}}
try{
 if(!db)throw Error('Secure account service is unavailable. Refresh and try again.');
 const {data:{session:s},error:se}=await db.auth.getSession();if(se)throw se;if(!s){location.replace('login.html');return;}session=s;
 document.querySelectorAll('[data-copy-address]').forEach(b=>b.addEventListener('click',()=>copyAddress(b)));
 const {data:settings,error}=await db.from('token_settings').select('price_usd_per_tag,sale_enabled').eq('setting_key','current').single();if(error)throw error;
 priceUsd=Number(settings.price_usd_per_tag||0);saleEnabled=!!settings.sale_enabled;if(!priceUsd)throw Error('TAG USDT pricing is not configured.');
 const {data:testAllowed,error:te}=await db.rpc('can_run_internal_payment_test');if(te)throw te;testMode=testAllowed===true;
 const p=$('member-tag-price');if(p)p.textContent='$'+priceUsd.toFixed(2)+' USDT per TAG';const u=$('member-tag-price-updated');if(u)u.textContent='USDT · Aptos network only. Prices are set by TAG administration.';
 const form=$('manual-proof-form'),note=$('manual-proof-status'),submit=$('manual-proof-submit'),file=$('manual-payment-proof');
 if(testMode){note.textContent='Internal test account: simulated purchases only. No real payment or receipt is required.';file.required=false;file.disabled=true;}
 if(!saleEnabled&&!testMode){note.textContent='Purchases are temporarily paused. Do not send funds.';submit.disabled=true;}
 form?.addEventListener('submit',async e=>{
  e.preventDefault();if(!saleEnabled&&!testMode){note.textContent='Purchases are paused. Do not send funds.';return;}
  const totalIn=Number($('manual-payment-amount').value),receipt=file.files?.[0];if(!Number.isFinite(totalIn)||totalIn<=0){note.textContent='Enter the exact total USDT amount sent, including the 1% fee.';return;}
  const total=Number(totalIn.toFixed(6)),principal=Number((total/1.01).toFixed(6)),fee=Number((total-principal).toFixed(6)),tokens=Number((principal/priceUsd).toFixed(9));if(tokens<=0){note.textContent='The amount is too small to allocate TAG.';return;}
  let path=null;
  if(!testMode){const m={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',heif:'image/heif',avif:'image/avif',pdf:'application/pdf'},ext=receipt?.name?.split('.').pop()?.toLowerCase()||'',mime=m[ext]||(Object.values(m).includes(receipt?.type)?receipt.type:'');if(!receipt||receipt.size<=0||receipt.size>5242880||!mime){note.textContent='Unsupported receipt format. Upload JPG, PNG, WEBP, HEIC/HEIF, AVIF or PDF, no larger than 5 MB.';return;}submit.disabled=true;note.textContent='Uploading receipt securely…';try{path=session.user.id+'/'+crypto.randomUUID()+'.'+ext;const up=await db.storage.from('payment-proofs').upload(path,receipt,{contentType:mime,upsert:false});if(up.error)throw up.error;}catch(err){submit.disabled=false;note.textContent=err.message||'Receipt upload failed.';return;}}
  else{submit.disabled=true;note.textContent='Submitting simulated test purchase…';}
  try{const {data:pr,error:pe}=await db.from('token_settings').select('price_usd_per_tag').eq('setting_key','current').single();if(pe)throw pe;
   const {data:req,error}=await db.from('purchase_requests').insert({user_id:session.user.id,payment_method:testMode?'simulated_test':'manual_transfer',network:'aptos',payment_asset:'USDT',amount:principal,fee_percent:1,fee_amount:fee,total_amount:total,price_usd_per_tag:pr.price_usd_per_tag,requested_tag_amount:tokens,token_amount:null,is_simulated:testMode,status:'pending',proof_path:path,manual_admin_verified:false}).select('id').single();if(error)throw error;
   form.reset();if(testMode){file.disabled=true;file.required=false;}note.textContent=testMode?'Simulated test purchase submitted for admin review. No funds were transferred. Reference: '+req.id:'USDT on Aptos payment submitted. Awaiting administrator verification. TAG will only be credited after the incoming transfer is confirmed. Reference: '+req.id;
  }catch(err){if(path)await db.storage.from('payment-proofs').remove([path]);note.textContent=err.message||'Could not submit purchase.';}finally{submit.disabled=false;}
 });
 if(!saleEnabled&&!testMode){const n=$('member-notice');if(n)n.textContent='Purchases are temporarily paused. Do not send funds.';}
}catch(err){console.error('[TAG Aptos payment]',err);const n=$('manual-proof-status')||$('page-message');if(n)n.textContent=err.message||'Could not load payment information.';}
})();