(async()=>{
'use strict';
const $=id=>document.getElementById(id),db=window.tagSupabase;
const fmt=n=>Number(n||0).toLocaleString(undefined,{maximumFractionDigits:6});
const date=v=>v?new Date(v).toLocaleString():'—';
const cell=(tr,v)=>{const td=document.createElement('td');td.textContent=String(v??'—');tr.appendChild(td);return td;};
let session=null,members=[],purchases=[],internalTestIds=new Set();
const status=v=>{const e=$('admin-load-status');if(e)e.textContent=v;};
function renderMembers(){
 const body=$('member-admin-rows');if(!body)return;body.replaceChildren();
 const q=($('member-search')?.value||'').trim().toLowerCase();
 const rows=members.filter(m=>(m.full_name||'').toLowerCase().includes(q)||(m.email||'').toLowerCase().includes(q)||(internalTestIds.has(m.id)&&'internal test'.includes(q)));
 if(!rows.length){const tr=document.createElement('tr'),td=cell(tr,q?'No matching members.':'No member profiles found.');td.colSpan=5;body.append(tr);return;}
 rows.forEach(m=>{const tr=document.createElement('tr');cell(tr,m.full_name||'Member');cell(tr,m.email);const kind=cell(tr,internalTestIds.has(m.id)?'Internal test':'Member');if(internalTestIds.has(m.id))kind.className='admin-state pending';cell(tr,date(m.created_at));cell(tr,String(m.id||'').slice(0,8)+'…');body.append(tr);});
}
function renderPurchases(){
 const body=$('purchase-admin-rows');if(!body)return;body.replaceChildren();
 const q=($('purchase-search')?.value||'').trim().toLowerCase(),filter=$('purchase-filter')?.value||'all';
 const rows=purchases.filter(r=>(filter==='all'||r.status===filter)&&[r.user_id,r.payment_method,r.amount,r.fee_amount,r.total_amount,r.payment_asset,r.transaction_reference,r.status,r.is_simulated?'simulated test':'',internalTestIds.has(r.user_id)?'internal test':'member'].some(v=>String(v??'').toLowerCase().includes(q)));
 if(!rows.length){const tr=document.createElement('tr'),td=cell(tr,purchases.length?'No submissions match this filter.':'No purchase submissions received.');td.colSpan=14;body.append(tr);return;}
 rows.forEach(r=>{
  const tr=document.createElement('tr');
  cell(tr,String(r.user_id||'').slice(0,8)+'…');const classification=cell(tr,internalTestIds.has(r.user_id)?'Internal test':'Member');if(internalTestIds.has(r.user_id))classification.className='admin-state pending';cell(tr,date(r.created_at));cell(tr,r.is_simulated?'SIMULATED TEST · no SOL':r.payment_method);
  cell(tr,fmt(r.amount)+' '+(r.payment_asset||'—'));cell(tr,fmt(r.fee_amount??(Number(r.amount||0)*.01))+' '+(r.payment_asset||'—'));
  cell(tr,fmt(r.total_amount??(Number(r.amount||0)*1.01))+' '+(r.payment_asset||'—'));cell(tr,r.token_amount==null?'Pending approval':fmt(r.token_amount)+' TAG');
  cell(tr,r.payment_asset);cell(tr,r.transaction_reference);
  const proofCell=cell(tr,'');
  if(r.proof_path){
   const proof=document.createElement('button');proof.type='button';proof.textContent='View payment proof';
   proof.addEventListener('click',async()=>{proof.disabled=true;try{const {data,error}=await db.storage.from('payment-proofs').createSignedUrl(r.proof_path,120);if(error)throw error;window.open(data.signedUrl,'_blank','noopener,noreferrer');}catch(e){const msg=$('admin-message');if(msg)msg.textContent=e.message||'Could not open proof.';}finally{proof.disabled=false;}});
   proofCell.append(proof);
  }else proofCell.textContent='Not attached';
  const chain=cell(tr,r.is_simulated?'Simulated · no on-chain payment':(r.chain_verified_at?'Verified · slot '+(r.chain_slot??'—'):'Not verified'));chain.className='admin-state '+((r.chain_verified_at||r.is_simulated)?'approved':'pending');
  const st=cell(tr,r.status||'unknown');st.className='admin-state '+(r.status||'unknown');
  const actions=cell(tr,'');actions.className='admin-actions';
  if(r.status==='pending')for(const next of ['approved','rejected']){
   const b=document.createElement('button');b.type='button';b.className=next==='approved'?'admin-approve':'admin-reject';b.textContent=next==='approved'?'Approve & credit':'Reject';
   if(next==='approved'&&!r.chain_verified_at&&!r.is_simulated&&r.payment_method!=='manual_transfer'){b.disabled=true;b.title='Server-side Solana verification is required before approval.';}
   b.addEventListener('click',async()=>{
    const prompt=next==='approved'
      ?(r.payment_method==='manual_transfer'?'MANUAL PAYMENT CHECK: Open the attached receipt and independently inspect the transaction signature on Solscan. Confirm the receiving address, asset, exact total and sender. Only approve if the transfer is confirmed and matches this request.':'')
      ||(r.is_simulated?'Approve this clearly marked simulated test purchase? It will credit the internal TAG dashboard balance. No SOL was transferred.':'The server has verified this '+r.payment_asset+' transfer on Solana. Confirm the 1% fee and purchase amount before approving. Approval will credit the member’s internal TAG dashboard balance.')
      :'Reject this purchase request?';
    if(!confirm(prompt))return;b.disabled=true;
    try{
     if(next==='approved'){
      if(r.payment_method==='manual_transfer'){
       if(!r.proof_path||!r.transaction_reference||!r.sender_wallet)throw new Error('Manual submission is missing proof or transaction details.');
       const total=Number(r.total_amount),scale=r.payment_asset==='SOL'?9:6;
       const attestation={
        manual_admin_verified:true,chain_verified_at:new Date().toISOString(),
        chain_recipient:r.payment_asset==='SOL'?'7NyKQSfbquAKDLLJEywfqgPk7pXMbif6TzfN1kJygFdU':'ADrJjkMknMcFocDMey2oEBd8hf8jVSXs2Zg3stgAXHbc',
        chain_amount_lamports:r.payment_asset==='SOL'?Math.round(total*1e9):null,
        chain_amount_atomic:r.payment_asset==='USDT'?Math.round(total*1e6):null,
        chain_token_mint:r.payment_asset==='USDT'?'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB':null
       };
       const {error:attestError}=await db.from('purchase_requests').update(attestation).eq('id',r.id).eq('status','pending');
       if(attestError)throw attestError;
      }
      const {data,error}=await db.rpc('approve_tag_purchase',{p_purchase_id:r.id});if(error)throw error;
      await load();const msg=$('admin-message');if(msg)msg.textContent='Approved. '+fmt(data?.tag_credited)+' TAG credited to the member’s internal dashboard wallet. Fee: '+fmt(data?.fee_amount)+' '+(data?.payment_asset||r.payment_asset)+'.';
     }else{
      const {data,error}=await db.from('purchase_requests').update({status:'rejected',reviewed_by:session.user.id,reviewed_at:new Date().toISOString()}).eq('id',r.id).eq('status','pending').select('id');
      if(error)throw error;if(!data?.length)throw new Error('No record changed. It may already have been reviewed.');
      await load();const msg=$('admin-message');if(msg)msg.textContent='Purchase request rejected.';
     }
    }catch(e){const msg=$('admin-message');if(msg)msg.textContent=e.message||'Could not update request.';b.disabled=false;}
   });actions.append(b);
  }else actions.textContent='Reviewed';
  body.append(tr);
 });
}
async function setupUsdtReceivingAccount(){
 const check=$('check-usdt-account'),note=$('usdt-account-status');
 if(!check||!note)return;
 const destination='ADrJjkMknMcFocDMey2oEBd8hf8jVSXs2Zg3stgAXHbc';
 const mintAddress='Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
 const inspect=async()=>{
  const web3=window.solanaWeb3,spl=window.splToken||window.SplToken;
  if(!web3||!spl?.getAssociatedTokenAddressSync)throw new Error('Solana token tools did not load. Refresh and try again.');
  const connection=new web3.Connection(web3.clusterApiUrl('mainnet-beta'),'confirmed');
  const owner=new web3.PublicKey(destination),mint=new web3.PublicKey(mintAddress);
  const ata=spl.getAssociatedTokenAddressSync(mint,owner,false,spl.TOKEN_PROGRAM_ID,spl.ASSOCIATED_TOKEN_PROGRAM_ID);
  const info=await connection.getAccountInfo(ata);
  if(!info){note.textContent='The locked Bybit destination has no initialized USDT token account yet. Do not accept USDT payments until Bybit confirms the deposit address is enabled for Solana USDT.';return;}
  const parsed=spl.unpackAccount(ata,info,spl.TOKEN_PROGRAM_ID);
  if(!parsed.mint.equals(mint)||!parsed.owner.equals(owner))throw new Error('The destination token account does not match the locked USDT mint and receiving address.');
  note.textContent='USDT receiving account is initialized and ready. Locked destination: '+destination+' · USDT token account: '+ata.toString();
 };
 check.addEventListener('click',async()=>{
  check.disabled=true;note.textContent='Checking the locked Bybit USDT receiving account on Solana…';
  try{await inspect();}catch(e){note.textContent=e.message||'Could not check the USDT receiving account.';}
  finally{check.disabled=false;}
 });
}
async function loadTokenPricing(){
 const form=$('token-pricing-form');if(!form)return;
 const note=$('pricing-status');
 try{
  const {data,error}=await db.from('token_settings').select('price_usd_per_tag,price_sol_per_tag,sale_enabled,updated_at').eq('setting_key','current').single();
  if(error)throw error;
  $('price-usd').value=Number(data.price_usd_per_tag).toFixed(2);
  $('price-sol').value=Number(data.price_sol_per_tag).toFixed(9);
  $('pricing-current-display').textContent='$'+Number(data.price_usd_per_tag).toFixed(2)+' USD / '+Number(data.price_usd_per_tag).toFixed(2)+' USDT · '+Number(data.price_sol_per_tag).toFixed(9)+' SOL per TAG';
  note.textContent='Loaded · last updated '+new Date(data.updated_at).toLocaleString()+(data.sale_enabled?' · sale enabled':' · sale remains disabled');
 }catch(e){note.textContent=e.message||'Could not load pricing.';}
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const usd=Number($('price-usd').value),sol=Number($('price-sol').value),button=$('save-token-pricing');
  if(!Number.isFinite(usd)||usd<=0||!Number.isFinite(sol)||sol<=0){note.textContent='Enter valid positive USD and SOL prices.';return;}
  if(!confirm('Save the new TAG prices? Members will see the updated prices immediately.'))return;
  button.disabled=true;note.textContent='Saving price changes…';
  try{
   const {data,error}=await db.from('token_settings').update({price_usd_per_tag:usd,price_sol_per_tag:sol,updated_by:session.user.id,updated_at:new Date().toISOString()}).eq('setting_key','current').select('price_usd_per_tag,price_sol_per_tag,updated_at').single();
   if(error)throw error;
   $('price-usd').value=Number(data.price_usd_per_tag).toFixed(2);
   $('price-sol').value=Number(data.price_sol_per_tag).toFixed(9);
   $('pricing-current-display').textContent='$'+Number(data.price_usd_per_tag).toFixed(2)+' USD / '+Number(data.price_usd_per_tag).toFixed(2)+' USDT · '+Number(data.price_sol_per_tag).toFixed(9)+' SOL per TAG';
   note.textContent='Prices saved successfully. Audit record created. Sale status is unchanged.';
  }catch(e){note.textContent=e.message||'Price update failed.';}
  finally{button.disabled=false;}
 });
}
async function load(){
 status('Loading secure platform records…');
 const needsMembers=!!$('member-admin-rows')||!!$('member-count');
 const needsPurchases=!!$('purchase-admin-rows')||!!$('pending-total');
 const {data:testIds,error:testError}=await db.rpc('admin_internal_test_user_ids');if(testError)throw testError;internalTestIds=new Set((testIds||[]).map(String));
 const requests=[];
 if(needsMembers)requests.push(db.from('profiles').select('id,full_name,email,created_at').order('created_at',{ascending:false}).limit(500));
 if(needsPurchases)requests.push(db.from('purchase_requests').select('id,user_id,payment_method,is_simulated,amount,fee_percent,fee_amount,total_amount,price_sol_per_tag,price_usd_per_tag,requested_tag_amount,payment_asset,token_amount,transaction_reference,proof_path,sender_wallet,status,chain_verified_at,chain_slot,chain_amount_lamports,chain_amount_atomic,chain_token_mint,created_at').order('created_at',{ascending:false}).limit(500));
 const results=await Promise.all(requests);let i=0;
 if(needsMembers){const r=results[i++];if(r.error)throw r.error;members=r.data||[];}
 if(needsPurchases){const r=results[i++];if(r.error)throw r.error;purchases=r.data||[];}
 const genuineMembers=members.filter(m=>!internalTestIds.has(m.id));const genuinePurchases=purchases.filter(r=>!internalTestIds.has(r.user_id));
 if($('member-count'))$('member-count').textContent=fmt(genuineMembers.length);
 if($('internal-test-count'))$('internal-test-count').textContent=fmt(internalTestIds.size);
 if($('pending-total'))$('pending-total').textContent=fmt(genuinePurchases.filter(r=>r.status==='pending').length);
 if($('approved-total')){const sums={};genuinePurchases.filter(r=>r.status==='approved').forEach(r=>{const a=r.payment_asset||'Unknown';sums[a]=(sums[a]||0)+Number(r.amount||0);});$('approved-total').textContent=Object.keys(sums).length?Object.entries(sums).map(([a,n])=>fmt(n)+' '+a).join(' · '):'0';}
 if($('tag-total'))$('tag-total').textContent=fmt(genuinePurchases.filter(r=>r.status==='approved').reduce((s,r)=>s+Number(r.token_amount||0),0));
 renderMembers();renderPurchases();status('Records loaded · '+new Date().toLocaleTimeString());
}
try{
 if(!db)throw new Error('Secure account service unavailable. Refresh and try again.');
 const {data:{session:s},error}=await db.auth.getSession();if(error)throw error;if(!s){location.replace('login.html');return;}
 const {data:roles,error:re}=await db.from('user_roles').select('role').eq('user_id',s.user.id);
 if(re||!roles?.some(x=>x.role==='admin')){await db.auth.signOut();location.replace('login.html');return;}
 session=s;if($('admin-email'))$('admin-email').textContent=s.user.email||'Administrator';
 $('member-search')?.addEventListener('input',renderMembers);$('purchase-search')?.addEventListener('input',renderPurchases);$('purchase-filter')?.addEventListener('change',renderPurchases);
 $('admin-refresh')?.addEventListener('click',async()=>{try{await load();}catch(e){status(e.message||'Refresh failed.');}});
 await load();
 await loadTokenPricing();
 await setupUsdtReceivingAccount();
}catch(e){console.error('[TAG admin]',e);status(e.message||'Admin page could not load.');}
})();