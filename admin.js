(async () => {
'use strict';
const $=id=>document.getElementById(id);
const db=window.tagSupabase;
const fmt=n=>Number(n||0).toLocaleString(undefined,{maximumFractionDigits:6});
const safeDate=value=>value?new Date(value).toLocaleString():'—';
const cell=(tr,value)=>{const td=document.createElement('td');td.textContent=String(value??'—');tr.appendChild(td);return td;};
const setStatus=value=>{const el=$('admin-load-status');if(el)el.textContent=value;};
let memberRows=[],purchaseRows=[],adminSession=null;
function renderMembers(){
 const body=$('member-admin-rows'),query=($('member-search').value||'').trim().toLowerCase();body.replaceChildren();
 const rows=memberRows.filter(m=>(m.full_name||'').toLowerCase().includes(query)||(m.email||'').toLowerCase().includes(query));
 if(!rows.length){const tr=document.createElement('tr');const td=cell(tr,query?'No matching members.':'No member profiles have been registered yet.');td.colSpan=4;body.appendChild(tr);return;}
 rows.forEach(m=>{const tr=document.createElement('tr');cell(tr,m.full_name||'Member');cell(tr,m.email||'—');cell(tr,safeDate(m.created_at));cell(tr,String(m.id||'').slice(0,8)+'…');body.appendChild(tr);});
}
function renderPurchases(){
 const body=$('purchase-admin-rows'),query=($('purchase-search').value||'').trim().toLowerCase(),filter=$('purchase-filter').value;body.replaceChildren();
 const rows=purchaseRows.filter(r=>(filter==='all'||r.status===filter)&&[r.user_id,r.payment_method,r.amount,r.payment_asset,r.transaction_reference,r.status].some(v=>String(v??'').toLowerCase().includes(query)));
 if(!rows.length){const tr=document.createElement('tr');const td=cell(tr,purchaseRows.length?'No submissions match this filter.':'No purchase submissions have been received.');td.colSpan=8;body.appendChild(tr);return;}
 rows.forEach(record=>{
  const tr=document.createElement('tr');cell(tr,String(record.user_id||'').slice(0,8)+'…');cell(tr,safeDate(record.created_at));cell(tr,record.payment_method||'—');cell(tr,fmt(record.amount));cell(tr,record.payment_asset||'—');cell(tr,record.transaction_reference||'—');
  const state=cell(tr,record.status||'unknown');state.className='admin-state '+(record.status||'unknown');
  const actions=cell(tr,'');actions.className='admin-actions';
  if(record.status==='pending'){
   for(const nextStatus of ['approved','rejected']){
    const button=document.createElement('button');button.type='button';button.className=nextStatus==='approved'?'admin-approve':'admin-reject';button.textContent=nextStatus==='approved'?'Approve':'Reject';
    button.addEventListener('click',async()=>{
     const message=nextStatus==='approved'?'Approve this request in the internal TAG records? Only do this after independently verifying the payment on-chain. This action does not transfer funds or tokens.':'Reject this request in the internal TAG records?';
     if(!window.confirm(message))return;
     button.disabled=true;setStatus('Updating purchase record…');
     try{
      const {data,error}=await db.from('purchase_requests').update({status:nextStatus,reviewed_by:adminSession.user.id,reviewed_at:new Date().toISOString()}).eq('id',record.id).eq('status','pending').select('id');
      if(error)throw error;if(!data||!data.length)throw new Error('No record was changed. It may already have been reviewed; refresh the dashboard.');
      record.status=nextStatus;await loadData();$('admin-message').textContent='Purchase request status updated to '+nextStatus+'.';
     }catch(error){$('admin-message').textContent=error.message||'Could not update this request.';button.disabled=false;setStatus('A review action needs attention.');}
    });
    actions.appendChild(button);
   }
  }else actions.textContent='Reviewed';
  body.appendChild(tr);
 });
}
async function loadData(){
 setStatus('Refreshing member and purchase records…');
 const [members,purchases]=await Promise.all([
  db.from('profiles').select('id,full_name,email,created_at').order('created_at',{ascending:false}).limit(500),
  db.from('purchase_requests').select('id,user_id,payment_method,amount,payment_asset,token_amount,transaction_reference,status,created_at').order('created_at',{ascending:false}).limit(500)
 ]);
 if(members.error)throw members.error;if(purchases.error)throw purchases.error;
 memberRows=members.data||[];purchaseRows=purchases.data||[];
 const approved=purchaseRows.filter(r=>r.status==='approved'),totals={};
 approved.forEach(r=>{const asset=r.payment_asset||'Unknown';totals[asset]=(totals[asset]||0)+Number(r.amount||0);});
 $('member-count').textContent=fmt(memberRows.length);$('pending-total').textContent=fmt(purchaseRows.filter(r=>r.status==='pending').length);
 $('approved-total').textContent=Object.keys(totals).length?Object.entries(totals).map(([asset,total])=>fmt(total)+' '+asset).join(' · '):'0';
 $('tag-total').textContent=fmt(approved.reduce((sum,r)=>sum+Number(r.token_amount||0),0));
 renderMembers();renderPurchases();setStatus('Data loaded · '+new Date().toLocaleTimeString());
}
try{
 if(!db)throw new Error('Secure account service did not load. Refresh and try again.');
 const {data:{session},error}=await db.auth.getSession();if(error)throw error;
 if(!session){window.location.replace('login.html');return;}
 const {data:roles,error:roleError}=await db.from('user_roles').select('role').eq('user_id',session.user.id);
 if(roleError||!roles?.some(r=>r.role==='admin')){await db.auth.signOut();window.location.replace('login.html');return;}
 adminSession=session;$('admin-email').textContent=session.user.email||'Signed-in administrator';
 $('member-search').addEventListener('input',renderMembers);$('purchase-search').addEventListener('input',renderPurchases);$('purchase-filter').addEventListener('change',renderPurchases);
 $('admin-refresh').addEventListener('click',async()=>{try{await loadData();$('admin-message').textContent='Dashboard data refreshed.';}catch(e){setStatus(e.message||'Refresh failed.');}});
 await loadData();
}catch(error){console.error('[TAG admin]',error);setStatus(error.message||'Admin dashboard could not load.');$('member-admin-rows').innerHTML='<tr><td colspan="4">Unable to load member profiles.</td></tr>';$('purchase-admin-rows').innerHTML='<tr><td colspan="8">Unable to load purchase submissions.</td></tr>';}
})();