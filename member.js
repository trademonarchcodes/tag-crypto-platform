(async () => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = window.tagSupabase;
  const message = text => { const el=$('dashboard-message'); if(el) el.textContent=text; };
  const fmt = value => Number(value || 0).toLocaleString(undefined,{maximumFractionDigits:6});
  const cell = (row, text) => { const td=document.createElement('td'); td.textContent=String(text ?? '—'); row.appendChild(td); return td; };
  try {
    if (!db) throw new Error('The secure account service did not load. Refresh the page and try again.');
    const {data:{session},error:sessionError}=await db.auth.getSession();
    if(sessionError) throw sessionError;
    if(!session){window.location.replace('login.html');return;}
    const user=session.user;
    const {data:roles,error:roleError}=await db.from('user_roles').select('role').eq('user_id',user.id);
    if(roleError) throw new Error('We could not verify your account permissions.');
    if(roles?.some(row=>row.role==='admin')){window.location.replace('admin.html');return;}
    const {data:profile,error:profileError}=await db.from('profiles').select('full_name,email').eq('id',user.id).maybeSingle();
    if(profileError) throw profileError;
    $('member-name').textContent=profile?.full_name || user.email || 'Member';
    $('member-email').textContent=user.email || '';
    $('profile-name').value=profile?.full_name || '';
    $('profile-email').value=user.email || '';

    const {data:records,error:recordsError}=await db.from('purchase_requests')
      .select('id,payment_method,amount,payment_asset,token_amount,transaction_reference,status,created_at')
      .eq('user_id',user.id).order('created_at',{ascending:false});
    if(recordsError) throw recordsError;
    const all=records||[], approved=all.filter(row=>row.status==='approved');
    const totals={};
    approved.forEach(row=>{const asset=row.payment_asset||'Unknown';totals[asset]=(totals[asset]||0)+Number(row.amount||0);});
    $('total-deposited').textContent=Object.keys(totals).length?Object.entries(totals).map(([asset,total])=>fmt(total)+' '+asset).join(' · '):'0';
    $('tag-purchased').textContent=fmt(approved.reduce((sum,row)=>sum+Number(row.token_amount||0),0))+' TAG';
    $('pending-count').textContent=String(all.filter(row=>row.status==='pending').length);
    $('tag-staked').textContent='0 TAG';
    const body=$('purchase-rows'); body.replaceChildren();
    if(!all.length){const tr=document.createElement('tr');const td=cell(tr,'No purchase records yet.');td.colSpan=6;body.appendChild(tr);}
    all.forEach(record=>{
      const tr=document.createElement('tr');
      cell(tr,new Date(record.created_at).toLocaleDateString());
      cell(tr,String(record.payment_method||'—').replaceAll('_',' '));
      cell(tr,fmt(record.amount)+' '+(record.payment_asset||''));
      cell(tr,fmt(record.token_amount)+' TAG');
      cell(tr,record.status||'—');
      const ref=String(record.transaction_reference||'');cell(tr,ref?ref.slice(0,15)+(ref.length>15?'…':''):'—');
      body.appendChild(tr);
    });
    const {data:wallets,error:walletError}=await db.from('wallets').select('network,address,verification_status').eq('user_id',user.id);
    if(walletError) throw walletError;
    const walletBox=$('wallet-records');
    if(wallets?.length){
      walletBox.replaceChildren();
      wallets.forEach(wallet=>{
        const line=document.createElement('div');line.className='plan-row';
        const network=document.createElement('span');network.textContent=String(wallet.network||'').toUpperCase();
        const address=document.createElement('strong');const full=String(wallet.address||'');
        address.textContent=(full?full.slice(0,8)+'…'+full.slice(-5):'Address unavailable')+' · '+(wallet.verification_status||'pending');
        line.append(network,address);walletBox.appendChild(line);
      });
    }
    $('profile-form').addEventListener('submit',async event=>{
      event.preventDefault();
      const button=$('profile-form').querySelector('button[type="submit"]');
      button.disabled=true;$('profile-message').textContent='Saving…';
      try{
        const fullName=$('profile-name').value.trim();
        if(fullName.length<2) throw new Error('Please enter at least 2 characters for your name.');
        const {error}=await db.from('profiles').update({full_name:fullName}).eq('id',user.id);
        if(error) throw error;
        $('member-name').textContent=fullName;$('profile-message').textContent='Profile saved successfully.';
      }catch(error){$('profile-message').textContent=error.message||'Could not save profile.';}
      finally{button.disabled=false;}
    });
  } catch(error) {
    console.error('[TAG member dashboard]',error);
    message(error.message||'The dashboard could not load. Refresh and try again.');
  }
})();
