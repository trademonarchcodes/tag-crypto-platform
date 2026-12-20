(async () => {
  'use strict';
  const db = window.tagSupabase;
  const $ = id => document.getElementById(id);
  const fmt = n => Number(n || 0).toLocaleString(undefined,{maximumFractionDigits:6});
  const say = (message, error=false) => { const el=$('staking-status'); if(el){el.textContent=message;el.dataset.state=error?'error':'ok';} };
  try {
    if (!db) throw new Error('Account service is unavailable. Refresh and try again.');
    const {data:{session},error:sessionError}=await db.auth.getSession();
    if(sessionError) throw sessionError;
    if(!session){location.replace('login.html');return;}
    const user=session.user;
    const {data:roles,error:roleError}=await db.from('user_roles').select('role').eq('user_id',user.id);
    if(roleError) throw roleError;
    if(roles?.some(r=>r.role==='admin')){location.replace('admin.html');return;}

    const refresh=async()=>{
      const [{data:balance,error:balanceError},{data:positions,error:positionsError}]=await Promise.all([
        db.from('tag_balances').select('available_balance,staked_balance').eq('user_id',user.id).maybeSingle(),
        db.from('staking_positions').select('id,amount,status,started_at,ends_at').eq('user_id',user.id).order('created_at',{ascending:false})
      ]);
      if(balanceError) throw balanceError;
      if(positionsError) throw positionsError;
      $('stake-available').textContent=fmt(balance?.available_balance)+' TAG';
      $('stake-total').textContent=fmt(balance?.staked_balance)+' TAG';
      const list=$('staking-positions'); list.replaceChildren();
      if(!positions?.length){const p=document.createElement('p');p.className='disclosure';p.textContent='No staking positions yet.';list.append(p);}
      (positions||[]).forEach(pos=>{
        const row=document.createElement('div');row.className='personal-row';
        const info=document.createElement('div');
        const amount=document.createElement('strong');amount.textContent=fmt(pos.amount)+' TAG';
        const meta=document.createElement('p');meta.className='disclosure';meta.textContent=(pos.status==='active'?'Active':'Completed')+' · '+(pos.started_at?new Date(pos.started_at).toLocaleString():'—');
        info.append(amount,meta);row.append(info);
        if(pos.status==='active'){
          const btn=document.createElement('button');btn.type='button';btn.className='button button-secondary';btn.textContent='Unstake';
          btn.addEventListener('click',async()=>{btn.disabled=true;say('Returning TAG to your available balance…');try{const {error}=await db.rpc('unstake_tag',{p_position_id:pos.id});if(error)throw error;await refresh();say('TAG returned to your available balance.');}catch(e){say(e.message||'Could not unstake this position.',true);btn.disabled=false;}});
          row.append(btn);
        }
        list.append(row);
      });
    };
    await refresh();
    $('stake-form').addEventListener('submit',async ev=>{
      ev.preventDefault();
      const btn=$('stake-submit');const amount=Number($('stake-amount').value);
      if(!Number.isFinite(amount)||amount<=0){say('Enter a valid TAG amount.',true);return;}
      btn.disabled=true;say('Moving TAG into your internal staking position…');
      try{
        const {error}=await db.rpc('stake_tag',{p_amount:amount});
        if(error) throw error;
        $('stake-amount').value='';
        await refresh();
        say('TAG successfully staked in your internal platform balance. No rewards are currently configured.');
      }catch(e){say(e.message||'Could not stake TAG.',true);}
      finally{btn.disabled=false;}
    });
  }catch(e){console.error('[TAG staking]',e);say(e.message||'Staking could not load.',true);}
})();