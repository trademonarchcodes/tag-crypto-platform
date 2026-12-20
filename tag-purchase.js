(async () => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = window.tagSupabase;
  const DESTINATION = '7NyKQSfbquAKDLLJEywfqgPk7pXMbif6TzfN1kJygFdU';
  const say = (message, error=false) => {
    const el=$('purchase-status');
    if(el){el.textContent=message;el.dataset.state=error?'error':'ok';}
  };
  const fmt = value => Number(value || 0).toFixed(9);
  const toLamports = value => {
    const s=String(value);
    if(!/^\\d+(\\.\\d{1,9})?$/.test(s)) throw new Error('Invalid SOL total. Please contact support.');
    const [whole,frac='']=s.split('.');
    return BigInt(whole)*1000000000n+BigInt((frac+'000000000').slice(0,9));
  };
  let session=null, priceSol=0, saleEnabled=false, busy=false;
  let pendingVerification=null, paymentCompleted=false;

  async function verifyPending() {
    if(!pendingVerification) throw new Error('There is no pending payment verification.');
    const {data,error}=await db.functions.invoke('verify-solana-payment',{
      body:{
        purchase_id:pendingVerification.purchaseId,
        signature:pendingVerification.signature,
        sender_wallet:pendingVerification.sender
      }
    });
    if(error) throw error;
    if(!data?.verified) throw new Error(data?.error||'The payment has not been verified yet.');
    const signature=pendingVerification.signature;
    pendingVerification=null;
    paymentCompleted=true;
    say('Payment verified on Solana. Your TAG credit is awaiting administrator review. Transaction: '+signature);
    const button=$('connect-wallet-pay');
    if(button){button.textContent='Payment verified · awaiting review';button.disabled=true;}
  }

  try {
    if(!db) throw new Error('Secure account service is unavailable. Refresh and try again.');
    const {data:{session:current},error:sessionError}=await db.auth.getSession();
    if(sessionError) throw sessionError;
    if(!current){location.replace('login.html');return;}
    session=current;
    const {data:settings,error}=await db.from('token_settings')
      .select('price_sol_per_tag,sale_enabled').eq('setting_key','current').single();
    if(error) throw error;
    priceSol=Number(settings.price_sol_per_tag||0);
    saleEnabled=!!settings.sale_enabled;

    const quantity=$('tag-quantity'), button=$('connect-wallet-pay');
    const calculate=()=>{
      const amount=Math.max(0,Number(quantity?.value||0));
      const principal=amount*priceSol, fee=principal*.01, total=principal+fee;
      if($('purchase-principal'))$('purchase-principal').textContent=fmt(principal)+' SOL';
      if($('purchase-fee'))$('purchase-fee').textContent=fmt(fee)+' SOL';
      if($('purchase-total'))$('purchase-total').textContent=fmt(total)+' SOL';
      if(button){
        button.disabled=!saleEnabled||busy||paymentCompleted||(!pendingVerification&&(!Number.isFinite(amount)||amount<=0));
        if(pendingVerification)button.textContent='Retry payment verification';
      }
    };
    quantity?.addEventListener('input',calculate);
    calculate();

    if(!saleEnabled){
      if(button){button.disabled=true;button.setAttribute('aria-disabled','true');button.textContent='Purchases temporarily paused';}
      say('Purchases are temporarily paused. Do not send SOL or submit a payment. Your member account remains active.');
      return;
    }

    if(button){
      button.textContent='Connect wallet & pay';
      button.addEventListener('click',async()=>{
        if(busy||paymentCompleted)return;
        if(pendingVerification){
          busy=true;button.disabled=true;button.textContent='Verifying existing payment…';
          try{
            await verifyPending();
          }catch(e){
            say((e?.message||'Verification is still pending.')+' Do not pay again. Transaction: '+pendingVerification.signature,true);
            button.textContent='Retry payment verification';
          }finally{busy=false;if(pendingVerification){button.disabled=false;button.textContent='Retry payment verification';}}
          return;
        }

        const tagAmount=Number(quantity?.value);
        if(!Number.isFinite(tagAmount)||tagAmount<=0||!Number.isInteger(tagAmount)){
          say('Enter a whole-number TAG amount greater than zero.',true);return;
        }
        const provider=window.phantom?.solana||window.solana;
        if(!provider?.isPhantom){
          say('Phantom wallet was not detected. Open this page in a browser with Phantom installed.',true);return;
        }

        busy=true;calculate();button.textContent='Connecting wallet…';
        let purchaseId=null, signature=null, sender=null;
        try{
          const connected=await provider.connect();
          sender=connected.publicKey?.toString()||provider.publicKey?.toString();
          if(!sender)throw new Error('Could not read the connected Phantom wallet.');

          say('Preparing your secure purchase request…');
          const {data:purchase,error:insertError}=await db.from('purchase_requests').insert({
            user_id:session.user.id,
            payment_method:'connected_wallet',
            network:'solana',
            payment_asset:'SOL',
            amount:0.000000001,
            requested_tag_amount:tagAmount,
            token_amount:null,
            status:'pending'
          }).select('id,total_amount').single();
          if(insertError)throw insertError;
          purchaseId=purchase.id;

          const totalLamports=toLamports(purchase.total_amount);
          if(totalLamports>BigInt(Number.MAX_SAFE_INTEGER)){
            throw new Error('Payment amount exceeds the safe transaction limit. No payment was sent.');
          }
          const solana=window.solanaWeb3;
          if(!solana)throw new Error('Solana transaction library did not load. Your request was created but no payment was sent.');

          const connection=new solana.Connection(solana.clusterApiUrl('mainnet-beta'),'confirmed');
          const latest=await connection.getLatestBlockhash('confirmed');
          const transaction=new solana.Transaction({
            feePayer:provider.publicKey,
            recentBlockhash:latest.blockhash
          }).add(solana.SystemProgram.transfer({
            fromPubkey:provider.publicKey,
            toPubkey:new solana.PublicKey(DESTINATION),
            lamports:Number(totalLamports)
          }));

          say('Review the SOL transfer in Phantom. Confirm only if the amount and recipient are correct.');
          const sent=await provider.signAndSendTransaction(transaction);
          signature=typeof sent==='string'?sent:sent.signature;
          if(!signature)throw new Error('Phantom did not return a transaction signature.');

          pendingVerification={purchaseId,signature,sender};
          say('Payment submitted. Waiting for independent Solana verification…');
          let lastError=null;
          for(let attempt=0;attempt<3;attempt++){
            try{await verifyPending();lastError=null;break;}
            catch(e){lastError=e;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,3000));}
          }
          if(lastError)throw lastError;
        }catch(e){
          console.error('[TAG payment]',e);
          const message=e?.message||'Payment could not be completed.';
          if(signature&&pendingVerification){
            say(message+' Your transaction signature is '+signature+'. Do not pay again. Use Retry payment verification.',true);
            button.textContent='Retry payment verification';
          }else{
            say(message+(purchaseId?' Your purchase request is saved; no confirmed payment was recorded.':'') ,true);
          }
        }finally{
          busy=false;
          if(pendingVerification){button.disabled=false;button.textContent='Retry payment verification';}
          else if(!paymentCompleted){button.textContent='Connect wallet & pay';calculate();}
        }
      });
    }
  }catch(error){
    console.error('[TAG purchase page]',error);
    say(error?.message||'Could not load purchase information.',true);
  }
})();