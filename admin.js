(async () => {
  'use strict';
  const $=id=>document.getElementById(id);
  const db=window.tagSupabase;
  const status=text=>{const el=$('admin-message');if(el)el.textContent=text;};
  const fmt=n=>Number(n||0).toLocaleString(undefined,{maximumFractionDigits:6});
  const addCell=(tr,value)=>{const td=document.createElement('td');td.textContent=String(value??'—');tr.appendChild(td);return td;};
  try{
    if(!db)throw new Error('The secure account service did not load. Refresh and try again.');
    const {data:{session},error:sessionError}=await db.auth.getSession();
    if(sessionError)throw sessionError;
    if(!session){window.location.replace('login.html');return;}
    const {data:roles,error:roleError}=await db.from('user_roles').select('role').eq('user_id',session.user.id);
    if(roleError||!roles?.some(row=>row.role==='admin')){await db.auth.signOut();window.location.replace('login.html');return;}
    $('admin-email').textContent=session.user.email||'';
    const [members,purchases]=await Promise.all([
      db.from('profiles').select('id,full_name,email,created_at').order('created_at',{ascending:false}).limit(200),
      db.from('purchase_requests').select('id,user_id,payment_method,amount,payment_asset,token_amount,transaction_reference,status,created_at').order('created_at',{ascending:false}).limit(300)
    ]);
    if(members.error)throw members.error;if(purchases.error)throw purchases.error;
    const ms=members.data||[],ps=purchases.data||[],approved=ps.filter(row=>row.status==='approved');
    $('member-count').textContent=String(ms.length);
    $('pending-total').textContent=String(ps.filter(row=>row.status==='pending').length);
    const totals={};approved.forEach(row=>{const asset=row.payment_asset||'Unknown';totals[asset]=(totals[asset]||0)+Number(row.amount||0);});
    $('approved-total').textContent=Object.keys(totals).length?Object.entries(totals).map(([asset,total])=>fmt(total)+' '+asset).join(' · '):'0';
    $('tag-total').textContent=fmt(approved.reduce((sum,row)=>sum+Number(row.token_amount||0),0));
    const memberBody=$('member-admin-rows');memberBody.replaceChildren();
    if(!ms.length){const tr=document.createElement('tr');const td=addCell(tr,'No members yet.');td.colSpan=3;memberBody.appendChild(tr);}
    ms.forEach(member=>{const tr=document.createElement('tr');addCell(tr,member.full_name||'Member');addCell(tr,member.email||'—');addCell(tr,member.created_at?new Date(member.created_at).toLocaleDateString():'—');memberBody.appendChild(tr);});
    const purchaseBody=$('purchase-admin-rows');purchaseBody.replaceChildren();
    if(!ps.length){const tr=document.createElement('tr');const td=addCell(tr,'No purchase submissions.');td.colSpan=7;purchaseBody.appendChild(tr);}
    ps.forEach(record=>{
      const tr=document.createElement('tr');
      addCell(tr,String(record.user_id||'').slice(0,8)+'…');addCell(tr,record.payment_method||'—');
      addCell(tr,fmt(record.amount));addCell(tr,record.payment_asset||'—');addCell(tr,record.transaction_reference||'—');addCell(tr,record.status||'—');
      const actions=addCell(tr,'');
      if(record.status==='pending'){
        for(const nextStatus of ['approved','rejected']){
          const button=document.createElement('button');button.type='button';button.textContent=nextStatus==='approved'?'Approve':'Reject';
          button.addEventListener('click',async()=>{
            if(!window.confirm('Mark this request '+nextStatus+'? This only changes the internal record; it does not verify a blockchain payment or transfer funds/tokens.'))return;
            button.disabled=true;status('Updating purchase record…');
            try{
              const {error}=await db.from('purchase_requests').update({status:nextStatus,reviewed_by:session.user.id,reviewed_at:new Date().toISOString()}).eq('id',record.id).eq('status','pending');
              if(error)throw error;
              status('Purchase record updated. Refreshing dashboard…');window.location.reload();
            }catch(error){status(error.message||'Could not update this record.');button.disabled=false;}
          });
          actions.appendChild(button);
        }
      }else actions.textContent='—';
      purchaseBody.appendChild(tr);
    });
  }catch(error){console.error('[TAG admin dashboard]',error);status(error.message||'Admin dashboard could not load. Refresh and try again.');}
})();
