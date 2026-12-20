(async () => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = window.tagSupabase;
  const DESTINATION = '7NyKQSfbquAKDLLJEywfqgPk7pXMbif6TzfN1kJygFdU';
  const PENDING_KEY = 'tag_pending_sol_verification';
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
  let session=null, priceSol=0, saleEnabled=false, testMode=false, busy=false;
  let pendingVerification=null, paymentCompleted=false, testConnected=false;
  const testConnectionKey=()=> 'tag_test_connected_'+(session?.user?.id||'');

  function restorePendingVerification() {
    try {
      const saved=JSON.parse(sessionStorage.getItem(PENDING_KEY)||'null');
      if(saved&&typeof saved.purchaseId==='string'&&typeof saved.signature==='string'&&
         saved.signature.length>=80&&saved.signature.length<=100&&typeof saved.sender==='string'&&saved.sender.length>=32&&saved.sender.length<=44) {
        pendingVerification=saved;
      } else sessionStorage.removeItem(PENDING_KEY);
    } catch { sessionStorage.removeItem(PENDING_KEY); }
  }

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
    sessionStorage.removeItem(PENDING_KEY);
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
    restorePendingVerification();

    const {data:settings,error}=await db.from('token_settings')
      .select('price_sol_per_tag,sale_enabled').eq('setting_key','current').single();
    if(error) throw error;
    priceSol=Number(settings.price_sol_per_tag||0);
    const {data:testAllowed,error:testError}=await db.rpc('can_run_internal_payment_test');
    if(testError) throw testError;
    testMode=testAllowed===true;
    saleEnabled=!!settings.sale_enabled;
    if(testMode){try{testConnected=localStorage.getItem(testConnectionKey())==='1';}catch{}}

    const quantity=$('tag-quantity'), button=$('connect-wallet-pay');
    if(testMode&&quantity){quantity.value='100';quantity.min='1';quantity.step='1';quantity.readOnly=false;}
    const calculate=()=>{
      const amount=Math.max(0,Number(quantity?.value||0));
      const principal=amount*priceSol, fee=principal*.01, total=principal+fee;
      if($('purchase-principal'))$('purchase-principal').textContent=fmt(principal)+' SOL';
      if($('purchase-fee'))$('purchase-fee').textContent=fmt(fee)+' SOL';
      if($('purchase-total'))$('purchase-total').textContent=fmt(total)+' SOL';
      if(button){
        button.disabled=busy||(paymentCompleted&&!testMode)||(!testMode&&!pendingVerification&&(!saleEnabled||!Number.isFinite(amount)||amount<=0));
        button.textContent=testMode?(paymentCompleted?(testConnected?'Purchase submitted · Disconnect':'Purchase submitted · Connect'):(testConnected?'Connected · Buy TAG':'Connect Wallet')):(pendingVerification?'Retry payment verification':(saleEnabled?'Connect wallet & pay':'Purchases temporarily paused'));
      }
    };
    quantity?.addEventListener('input',calculate);
    calculate();

    if(testMode){
      say(testConnected?'Test account connected. You can submit a simulated purchase; no SOL will be transferred.':'Test account mode: connect locally first. No Phantom wallet or SOL payment is required.');
    }else if(!saleEnabled){
      say(pendingVerification
        ?'Sales are paused, but you have a payment awaiting verification. Retry verification below; do not send another payment.'
        :'Purchases are temporarily paused. Do not send SOL or submit a payment. Your member account remains active.');
    }

    if(button){
      button.addEventListener('click',async()=>{
        if(busy||paymentCompleted)return;
        if(testMode){
          if(paymentCompleted){
            testConnected=!testConnected;
            try{if(testConnected)localStorage.setItem(testConnectionKey(),'1');else localStorage.removeItem(testConnectionKey());}catch{}
            say(testConnected?'Purchase remains submitted for admin approval. Test session connected.':'Test session disconnected. The submitted simulated purchase remains awaiting admin approval.');
            calculate();
            return;
          }
          if(!testConnected){
            testConnected=true;
            try{localStorage.setItem(testConnectionKey(),'1');}catch{}
            button.textContent='Connected · Buy TAG';
            say('Test account connected. Choose a TAG quantity and tap Buy TAG to submit a simulated purchase. No SOL will be transferred.');
            calculate();
            return;
          }
          const tagAmount=Number($('tag-quantity')?.value||0);
          if(!Number.isSafeInteger(tagAmount)||tagAmount<=0){
            say('Enter a valid whole-number TAG quantity.',true);
            return;
          }
          busy=true;button.disabled=true;button.textContent='Submitting simulated purchase…';
          try{
            const {data:purchase,error:insertError}=await db.from('purchase_requests').insert({
              user_id:session.user.id,
              payment_method:'simulated_test',
              network:'solana',
              payment_asset:'SOL',
              amount:0,
              requested_tag_amount:tagAmount,
              token_amount:null,
              is_simulated:true,
              status:'pending'
            }).select('id,amount,fee_amount,total_amount,requested_tag_amount').single();
            if(insertError)throw insertError;
            paymentCompleted=true;
            say('Simulated purchase submitted successfully. Amount: '+fmt(purchase.amount)+' SOL · 1% fee: '+fmt(purchase.fee_amount)+' SOL · Total: '+fmt(purchase.total_amount)+' SOL. No SOL was sent. Your TAG credit is awaiting admin approval.');
            button.textContent='Test purchase submitted · awaiting approval';
          }catch(e){
            say(e?.message||'Could not submit the simulated test purchase.',true);
            button.textContent='Connected · Buy TAG';
          }finally{busy=false;calculate();}
          return;
        }
        if(pendingVerification){
          busy=true;button.disabled=true;button.textContent='Verifying existing payment…';
          try{await verifyPending();}
          catch(e){
            say((e?.message||'Verification is still pending.')+' Do not pay again. Transaction: '+pendingVerification.signature,true);
          }finally{busy=false;calculate();}
          return;
        }
        if(!saleEnabled){say('Purchases are temporarily paused. Do not send SOL.',true);return;}
        const tagAmount=Number($('tag-quantity')?.value||0);
        if(!Number.isFinite(tagAmount)||tagAmount<=0||!Number.isInteger(tagAmount)){
          say('Enter a valid whole-number TAG quantity before purchasing.',true);
          return;
        }

        const provider=window.phantom?.solana||window.solana||window.phantom?.ethereum;
        if(!provider?.isPhantom){
          say('Phantom wallet was not detected. Open this page inside Phantom on mobile or use a browser with the Phantom extension.',true);
          return;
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
          sessionStorage.setItem(PENDING_KEY,JSON.stringify(pendingVerification));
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
          }else{
            say(message+(purchaseId?' Your purchase request is saved; no confirmed payment was recorded.':'') ,true);
          }
        }finally{busy=false;calculate();}
      });
    }
  }catch(error){
    console.error('[TAG purchase page]',error);
    say(error?.message||'Could not load purchase information.',true);
  }
})();