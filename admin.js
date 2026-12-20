(async()=>{
'use strict';
const $=id=>document.getElementById(id),db=window.tagSupabase;
const fmt=n=>Number(n||0).toLocaleString(undefined,{maximumFractionDigits:6});
const date=v=>v?new Date(v).toLocaleString():'—';
const cell=(tr,v)=>{const td=document.createElement('td');td.textContent=String(v??'—');tr.appendChild(td);return td;};
let session=null,members=[],purchases=[];
const status=v=>{const e=$('admin-load-status');if(e)e.textContent=v;};
function renderMembers(){
 const body=$('member-admin-rows');if(!body)return;body.replaceChildren();
 const q=($('member-search')?.value||'').trim().toLowerCase();
 const rows=members.filter(m=>(m.full_name||'').toLowerCase().includes(q)||(m.email||'').toLowerCase().includes(q));
 if(!rows.length){const tr=document.createElement('tr'),td=cell(tr,q?'No matching members.':'No member profiles found.');td.colSpan=4;body.append(tr);return;}
 rows.forEach(m=>{const tr=document.createElement('tr');cell(tr,m.full_name||'Member');cell(tr,m.email);cell(tr,date(m.created_at));cell(tr,String(m.id||'').slice(0,8)+'…');body.append(tr);});
}
function renderPurchases(){
 const body=$('purchase-admin-rows');if(!body)return;body.replaceChildren();
 const q=($('purchase-search')?.value||'').trim().toLowerCase(),filter=$('purchase-filter')?.value||'all';
 const rows=purchases.filter(r=>(filter==='all'||r.status===filter)&&[r.user_id,r.payment_method,r.amount,r.payment_asset,r.transaction_reference,r.status].some(v=>String(v??'').toLowerCase().includes(q)));
 if(!rows.length){const tr=document.createElement('tr'),td=cell(tr,purchases.length?'No submissions match this filter.':'No purchase submissions received.');td.colSpan=8;body.append(tr);return;}
 rows.forEach(r=>{
  const tr=document.createElement('tr');cell(tr,String(r.user_id||'').slice(0,8)+'…');cell(tr,date(r.created_at));cell(tr,r.payment_method);cell(tr,fmt(r.amount));cell(tr,r.payment_asset);cell(tr,r.transaction_reference);
  const st=cell(tr,r.status||'unknown');st.className='admin-state '+(r.status||'unknown');const actions=cell(tr,'');actions.className='admin-actions';
  if(r.status==='pending')for(const next of ['approved','rejected']){
   const b=document.createElement('button');b.type='button';b.className=next==='approved'?'admin-approve':'admin-reject';b.textContent=next==='approved'?'Approve':'Reject';
   b.addEventListener('click',async()=>{if(!confirm(next==='approved'?'Approve this internal record only? Verify the payment on-chain first. No funds or tokens are moved.':'Reject this purchase request?'))return;b.disabled=true;
    try{const {data,error}=await db.from('purchase_requests').update({status:next,reviewed_by:session.user.id,reviewed_at:new Date().toISOString()}).eq('id',r.id).eq('status','pending').select('id');if(error)throw error;if(!data?.length)throw new Error('No record changed. It may already have been reviewed.');r.status=next;await load();const msg=$('admin-message');if(msg)msg.textContent='Internal request status updated: '+next+'.';}
    catch(e){const msg=$('admin-message');if(msg)msg.textContent=e.message||'Could not update request.';b.disabled=false;}
   });actions.append(b);
  }else actions.textContent='Reviewed';
  body.append(tr);
 });
}
async function load(){
 status('Loading secure platform records…');
 const needsMembers=!!$('member-admin-rows')||!!$('member-count');
 const needsPurchases=!!$('purchase-admin-rows')||!!$('pending-total');
 const requests=[];
 if(needsMembers)requests.push(db.from('profiles').select('id,full_name,email,created_at').order('created_at',{ascending:false}).limit(500));
 if(needsPurchases)requests.push(db.from('purchase_requests').select('id,user_id,payment_method,amount,payment_asset,token_amount,transaction_reference,status,created_at').order('created_at',{ascending:false}).limit(500));
 const results=await Promise.all(requests);let i=0;
 if(needsMembers){const r=results[i++];if(r.error)throw r.error;members=r.data||[];}
 if(needsPurchases){const r=results[i++];if(r.error)throw r.error;purchases=r.data||[];}
 if($('member-count'))$('member-count').textContent=fmt(members.length);
 if($('pending-total'))$('pending-total').textContent=fmt(purchases.filter(r=>r.status==='pending').length);
 if($('approved-total')){const sums={};purchases.filter(r=>r.status==='approved').forEach(r=>{const a=r.payment_asset||'Unknown';sums[a]=(sums[a]||0)+Number(r.amount||0);});$('approved-total').textContent=Object.keys(sums).length?Object.entries(sums).map(([a,n])=>fmt(n)+' '+a).join(' · '):'0';}
 if($('tag-total'))$('tag-total').textContent=fmt(purchases.filter(r=>r.status==='approved').reduce((s,r)=>s+Number(r.token_amount||0),0));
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
}catch(e){console.error('[TAG admin]',e);status(e.message||'Admin page could not load.');}
})();