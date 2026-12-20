(async()=>{'use strict';
const $=id=>document.getElementById(id),db=window.tagSupabase;
const section=document.querySelector('[data-section]')?.dataset.section||'overview';
const say=t=>{const e=$('page-message');if(e)e.textContent=t};
const fmt=n=>Number(n||0).toLocaleString(undefined,{maximumFractionDigits:6});
const td=(tr,v)=>{const e=document.createElement('td');e.textContent=String(v??'—');tr.appendChild(e);return e};
function renderPurchases(body,rows){
 body.replaceChildren();
 if(!rows.length){const tr=document.createElement('tr'),e=td(tr,'No purchase records yet.');e.colSpan=8;body.append(tr);return}
 rows.forEach(r=>{const tr=document.createElement('tr');
 td(tr,new Date(r.created_at).toLocaleString());
 const method=r.is_simulated?'SIMULATED TEST · no SOL':String(r.payment_method||'—').replaceAll('_',' ');
 td(tr,method);
 td(tr,fmt(r.amount)+' '+(r.payment_asset||''));
 td(tr,fmt(r.fee_amount??(Number(r.amount||0)*.01))+' '+(r.payment_asset||''));
 td(tr,fmt(r.total_amount??(Number(r.amount||0)*1.01))+' '+(r.payment_asset||''));
 const allocation=r.token_amount==null?(r.requested_tag_amount==null?'Pending approval':fmt(r.requested_tag_amount)+' TAG · pending'):fmt(r.token_amount)+' TAG';
 td(tr,allocation);
 const status=td(tr,r.status||'Pending');status.className='admin-state '+(r.status||'pending');
 const ref=String(r.transaction_reference||'');td(tr,ref?ref.slice(0,18)+(ref.length>18?'…':''):'—');
 body.append(tr);
 });
}
try{
 if(!db)throw new Error('Account service did not load. Refresh and try again.');
 const {data:{session},error:se}=await db.auth.getSession();if(se)throw se;if(!session){location.replace('login.html');return}
 const user=session.user;
 const {data:roles,error:re}=await db.from('user_roles').select('role').eq('user_id',user.id);if(re)throw re;if(roles?.some(r=>r.role==='admin')){location.replace('admin.html');return}
 const {data:profile,error:pe}=await db.from('profiles').select('full_name,email').eq('id',user.id).maybeSingle();if(pe)throw pe;
 const {data:tagBalance,error:tbe}=await db.from('tag_balances').select('available_balance,staked_balance').eq('user_id',user.id).maybeSingle();if(tbe)throw tbe;
 const availableBalance=Number(tagBalance?.available_balance||0),stakedBalance=Number(tagBalance?.staked_balance||0);
 document.querySelectorAll('[data-tag-available]').forEach(e=>e.textContent=fmt(availableBalance)+' TAG');
 document.querySelectorAll('[data-tag-staked]').forEach(e=>e.textContent=fmt(stakedBalance)+' TAG');
 if($('member-name'))$('member-name').textContent=profile?.full_name||'Member';if($('member-email'))$('member-email').textContent='';
 if($('profile-name'))$('profile-name').value=profile?.full_name||'';if($('profile-email'))$('profile-email').value=user.email||'';
 document.querySelectorAll('[data-nav]').forEach(a=>{if(a.dataset.nav===section){a.classList.add('active');a.setAttribute('aria-current','page')}});
 if(section==='overview'||section==='activity'){
  const {data:rows,error}=await db.from('purchase_requests').select('id,payment_method,is_simulated,requested_tag_amount,amount,fee_amount,total_amount,payment_asset,token_amount,transaction_reference,status,created_at').eq('user_id',user.id).order('created_at',{ascending:false});
  if(error)throw error;const all=rows||[],approved=all.filter(r=>r.status==='approved');
  if(section==='overview'){
   const sums={};approved.forEach(r=>{const asset=r.payment_asset||'Unknown';sums[asset]=(sums[asset]||0)+Number(r.total_amount??r.amount??0)});
   if($('total-deposited'))$('total-deposited').textContent=Object.keys(sums).length?Object.entries(sums).map(([a,n])=>fmt(n)+' '+a).join(' · '):'0';
   if($('tag-purchased'))$('tag-purchased').textContent=fmt(approved.reduce((s,r)=>s+Number(r.token_amount||0),0))+' TAG';
   if($('pending-count'))$('pending-count').textContent=String(all.filter(r=>r.status==='pending').length);
   const recent=$('overview-purchase-rows');if(recent)renderPurchases(recent,all.slice(0,10));
  }else{const body=$('purchase-rows');if(body)renderPurchases(body,all)}
 }
 if(section==='wallet'){
  const {data:wallets,error}=await db.from('wallets').select('network,address,verification_status').eq('user_id',user.id);if(error)throw error;
  const box=$('wallet-records');if(box&&wallets?.length){box.replaceChildren();wallets.forEach(w=>{const line=document.createElement('div');line.className='personal-row';const a=document.createElement('span');a.textContent=String(w.network||'Wallet').toUpperCase();const b=document.createElement('strong');const addr=String(w.address||'');b.textContent=(addr?addr.slice(0,8)+'…'+addr.slice(-5):'Address unavailable')+' · '+(w.verification_status||'pending');line.append(a,b);box.append(line)})}
 }
 if(section==='profile')$('profile-form').addEventListener('submit',async ev=>{ev.preventDefault();const btn=$('profile-form').querySelector('button');btn.disabled=true;$('profile-message').textContent='Saving…';try{const full_name=$('profile-name').value.trim();if(full_name.length<2)throw new Error('Enter at least 2 characters.');const {error}=await db.from('profiles').update({full_name}).eq('id',user.id);if(error)throw error;if($('member-name'))$('member-name').textContent=full_name;$('profile-message').textContent='Profile saved.'}catch(e){$('profile-message').textContent=e.message||'Could not save profile.'}finally{btn.disabled=false}});
}catch(e){console.error('[TAG member page]',e);say(e.message||'This page could not load. Refresh and try again.')}
})();