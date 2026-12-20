(async()=>{
'use strict';
const $=id=>document.getElementById(id),db=window.tagSupabase;
const DESTINATION='7NyKQSfbquAKDLLJEywfqgPk7pXMbif6TzfN1kJygFdU';
const fmt=n=>Number(n||0).toFixed(6);
const say=t=>{const e=$('purchase-status');if(e)e.textContent=t;};
let user=null,priceSol=0;
try{
 const {data:{session},error:se}=await db.auth.getSession();if(se)throw se;if(!session){location.replace('login.html');return;}user=session.user;
 const {data:s,error}=await db.from('token_settings').select('price_sol_per_tag,sale_enabled').eq('setting_key','current').single();if(error)throw error;
 priceSol=Number(s.price_sol_per_tag);
 const qty=$('tag-quantity');
 function calc(){const n=Number(qty.value||0),principal=n*priceSol,fee=principal*.01,total=principal+fee;$('purchase-principal').textContent=fmt(principal)+' SOL';$('purchase-fee').textContent=fmt(fee)+' SOL';$('purchase-total').textContent=fmt(total)+' SOL';return {n,principal,fee,total};}
 qty.addEventListener('input',calc);calc();
 if(!s.sale_enabled){say('Purchases are currently paused by TAG administration.');$('connect-wallet-pay').disabled=true;$('submit-manual-payment').disabled=true;return;}
 $('connect-wallet-pay').addEventListener('click',()=>{
  const v=calc();if(v.n<=0){say('Enter a valid TAG quantity.');return;}
  const uri='solana:'+DESTINATION+'?amount='+v.total.toFixed(9)+'&label=TAG%20Purchase&message=TAG%20purchase%20including%201%25%20fee';
  sessionStorage.setItem('tagPaymentMethod','connected_wallet');say('Opening your Solana wallet. Confirm the total payment there. After sending, return and submit the transaction signature for review.');
  location.href=uri;
 });
 async function submit(method,signature){
  const v=calc();if(!v.n||v.n<=0)throw new Error('Enter a valid TAG quantity.');
  const {error}=await db.from('purchase_requests').insert({user_id:user.id,payment_method:method,network:'solana',payment_asset:'SOL',amount:Number(v.principal.toFixed(9)),fee_percent:1,fee_amount:Number(v.fee.toFixed(9)),total_amount:Number(v.total.toFixed(9)),price_sol_per_tag:priceSol,requested_tag_amount:Number(v.n.toFixed(9)),transaction_reference:signature});
  if(error)throw error;
 }
 $('manual-payment-form').addEventListener('submit',async ev=>{
  ev.preventDefault();const b=$('submit-manual-payment'),sig=$('manual-signature').value.trim();if(sig.length<40){say('Enter a valid Solana transaction signature.');return;}
  b.disabled=true;try{const method=sessionStorage.getItem('tagPaymentMethod')==='connected_wallet'?'connected_wallet':'crypto_transfer';await submit(method,sig);sessionStorage.removeItem('tagPaymentMethod');say('Transfer reference submitted. Your request is pending admin verification and approval.');$('manual-signature').value='';}
  catch(e){say(e.message||'Could not submit transfer reference.');}finally{b.disabled=false;}
 });
}catch(e){console.error('[TAG purchase]',e);say(e.message||'Purchase page could not load.');}
})();