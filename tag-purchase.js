(async () => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = window.tagSupabase;
  const SOL_DESTINATION = '7NyKQSfbquAKDLLJEywfqgPk7pXMbif6TzfN1kJygFdU';
  const USDT_DESTINATION = 'ADrJjkMknMcFocDMey2oEBd8hf8jVSXs2Zg3stgAXHbc';
  const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
  const USDT_DECIMALS = 6;
  const PENDING_KEY = 'tag_pending_solana_payment';
  const say = (message, error=false) => {
    const el=$('purchase-status');
    if(el){el.textContent=message;el.dataset.state=error?'error':'ok';}
  };
  const fmt = (value, decimals=6) => Number(value||0).toLocaleString(undefined,{minimumFractionDigits:Math.min(decimals,2),maximumFractionDigits:decimals});
  const decimalToAtomic = (value, decimals) => {
    const s=String(value);
    if(!/^\d+(\.\d+)?$/.test(s)) throw new Error('Invalid payment amount.');
    const [whole,fraction='']=s.split('.');
    const normalized=fraction.replace(/0+$/,'');
    if(normalized.length>decimals) throw new Error('Amount has too many decimal places.');
    return BigInt(whole)*(10n**BigInt(decimals))+BigInt((normalized+'0'.repeat(decimals)).slice(0,decimals));
  };
  const trim = value => Number(value).toFixed(9).replace(/\.0+$|(?<=\.[0-9]*?)0+$/g,'').replace(/\.$/,'');
  let session=null,priceSol=0,priceUsd=0,saleEnabled=false,testMode=false,busy=false;
  let mode='tag',paymentAsset='SOL',testConnected=false,pendingVerification=null,paymentCompleted=false;
  const input=$('purchase-amount'),button=$('connect-wallet-pay');
  const testConnectionKey=()=> 'tag_test_connected_'+(session?.user?.id||'');

  async function copyReceivingAddress(button){
    const target=$(button.dataset.copyAddress);
    const status=$('address-copy-status');
    if(!target||!status)return;
    const address=target.textContent.trim();
    try{
      if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(address);
      else{
        const field=document.createElement('textarea');
        field.value=address;field.setAttribute('readonly','');
        field.style.position='fixed';field.style.opacity='0';
        document.body.appendChild(field);field.select();
        const copied=document.execCommand('copy');field.remove();
        if(!copied)throw new Error('Clipboard access was blocked.');
      }
      const original=button.textContent;
      button.textContent='✓ Address copied';
      status.textContent='Wallet address copied. Check the asset and network before sending.';
      window.setTimeout(()=>{button.textContent=original;},2200);
    }catch(error){
      status.textContent='Could not copy automatically. Press and hold the address above to copy it.';
    }
  }

  function restorePending(){
    try{
      const saved=JSON.parse(sessionStorage.getItem(PENDING_KEY)||'null');
      if(saved&&typeof saved.purchaseId==='string'&&typeof saved.signature==='string'&&
        saved.signature.length>=80&&saved.signature.length<=100&&typeof saved.sender==='string'&&
        saved.sender.length>=32&&saved.sender.length<=44&&['SOL','USDT'].includes(saved.asset)){
        pendingVerification=saved;
      }else sessionStorage.removeItem(PENDING_KEY);
    }catch{sessionStorage.removeItem(PENDING_KEY);}
  }

  function selected(){
    const raw=Number(input?.value||0);
    if(!Number.isFinite(raw)||raw<=0)return {valid:false};
    const asset=mode==='sol'?'SOL':mode==='usdt'?'USDT':paymentAsset;
    const price=asset==='SOL'?priceSol:priceUsd;
    let tagAmount=mode==='tag'?raw:raw/price;
    if(!Number.isFinite(tagAmount)||tagAmount<=0)return {valid:false};
    tagAmount=Number(tagAmount.toFixed(9));
    const scale=asset==='SOL'?9:6;
    const principal=Number((tagAmount*price).toFixed(scale));
    const fee=Number((principal*.01).toFixed(scale));
    const total=Number((principal+fee).toFixed(scale));
    return {valid:true,asset,tagAmount,principal,fee,total,scale};
  }

  function paintMode(){
    document.querySelectorAll('[data-purchase-mode]').forEach(b=>{
      const active=b.dataset.purchaseMode===mode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
    });
    const choice=$('tag-payment-choice');if(choice)choice.hidden=mode!=='tag';
    document.querySelectorAll('[data-payment-asset]').forEach(b=>{
      const active=b.dataset.paymentAsset===paymentAsset;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
    });
    const label=$('purchase-input-label');
    if(label)label.textContent=mode==='tag'?'TAG quantity':mode==='sol'?'SOL amount (purchase amount, before fee)':'USDT amount (purchase amount, before fee)';
    if(input){
      input.step=mode==='tag'?'0.000000001':mode==='sol'?'0.000000001':'0.000001';
      input.min=input.step;
      input.inputMode='decimal';
    }
    calculate();
  }

  function calculate(){
    const v=selected();
    if($('purchase-tag-allocation'))$('purchase-tag-allocation').textContent=v.valid?fmt(v.tagAmount,6)+' TAG':'— TAG';
    if($('purchase-principal'))$('purchase-principal').textContent=v.valid?fmt(v.principal,v.scale)+' '+v.asset:'—';
    if($('purchase-fee'))$('purchase-fee').textContent=v.valid?fmt(v.fee,v.scale)+' '+v.asset:'—';
    if($('purchase-total'))$('purchase-total').textContent=v.valid?fmt(v.total,v.scale)+' '+v.asset:'—';
    if(button){
      button.disabled=busy||(!testMode&&!pendingVerification&&!saleEnabled)||(!v.valid&&!pendingVerification);
      if(pendingVerification)button.textContent='Retry payment verification';
      else if(testMode)button.textContent=paymentCompleted?'Purchase submitted · Disconnect':(testConnected?'Connected · Buy TAG':'Connect Wallet');
      else button.textContent=saleEnabled?'Connect wallet & pay':'Purchases temporarily paused';
    }
  }

  async function verifyPending(){
    if(!pendingVerification)throw new Error('There is no pending payment verification.');
    const {data,error}=await db.functions.invoke('verify-solana-payment',{body:{
      purchase_id:pendingVerification.purchaseId,signature:pendingVerification.signature,sender_wallet:pendingVerification.sender
    }});
    if(error)throw error;
    if(!data?.verified)throw new Error(data?.error||'The payment has not been verified yet.');
    const asset=pendingVerification.asset,signature=pendingVerification.signature;
    pendingVerification=null;sessionStorage.removeItem(PENDING_KEY);paymentCompleted=true;
    say(asset+' payment verified on Solana. Your TAG credit is awaiting administrator review. Transaction: '+signature);
    calculate();
  }

  try{
    if(!db)throw new Error('Secure account service is unavailable. Refresh and try again.');
    const {data:{session:current},error:sessionError}=await db.auth.getSession();
    if(sessionError)throw sessionError;if(!current){location.replace('login.html');return;}session=current;
    restorePending();
    document.querySelectorAll('[data-copy-address]').forEach(b=>b.addEventListener('click',()=>copyReceivingAddress(b)));
    const {data:settings,error}=await db.from('token_settings').select('price_sol_per_tag,price_usd_per_tag,sale_enabled').eq('setting_key','current').single();
    if(error)throw error;
    priceSol=Number(settings.price_sol_per_tag||0);priceUsd=Number(settings.price_usd_per_tag||0);saleEnabled=!!settings.sale_enabled;
    if(!priceSol||!priceUsd)throw new Error('TAG pricing is not configured.');
    const {data:testAllowed,error:testError}=await db.rpc('can_run_internal_payment_test');if(testError)throw testError;
    testMode=testAllowed===true;
    if(testMode){try{testConnected=localStorage.getItem(testConnectionKey())==='1';}catch{}}
    if(input)input.value='100';
    document.querySelectorAll('[data-purchase-mode]').forEach(b=>b.addEventListener('click',()=>{
      mode=b.dataset.purchaseMode;
      if(mode==='sol')input.value=fmt(100*priceSol,9).replace(/,/g,'');
      else if(mode==='usdt')input.value=fmt(100*priceUsd,6).replace(/,/g,'');
      else input.value='100';
      paintMode();
    }));
    document.querySelectorAll('[data-payment-asset]').forEach(b=>b.addEventListener('click',()=>{
      paymentAsset=b.dataset.paymentAsset;paintMode();
    }));
    input?.addEventListener('input',calculate);
    paintMode();

    const proofForm=$('manual-proof-form');
    proofForm?.addEventListener('submit',async event=>{
      event.preventDefault();
      const note=$('manual-proof-status'),submit=$('manual-proof-submit'),file=$('manual-payment-proof')?.files?.[0];
      const asset=$('manual-payment-asset').value,amount=Number($('manual-payment-amount').value);
      const signature=$('manual-transaction-reference').value.trim(),senderWallet=$('manual-sender-wallet').value.trim();
      const v=selected();
      if(testMode){note.textContent='The internal test account uses its simulated purchase flow; no receipt or real transfer is needed.';return;}
      if(!saleEnabled){note.textContent='Purchases are paused. Do not send funds.';return;}
      if(!file||file.size>5242880||!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)){note.textContent='Choose a JPG, PNG, WEBP or PDF file no larger than 5 MB.';return;}
      if(!signature){note.textContent='Missing transaction signature. Open the completed transfer in Phantom or Solscan and copy its transaction signature—not a wallet address.';$('manual-transaction-reference').focus();return;}
      if(!/^[1-9A-HJ-NP-Za-km-z]{80,100}$/.test(signature)){note.textContent='That does not look like a Solana transaction signature. Paste the full transaction signature (usually 80–100 characters).';$('manual-transaction-reference').focus();return;}
      if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(senderWallet)){note.textContent='Enter the Solana wallet address you sent the payment FROM.';$('manual-sender-wallet').focus();return;}
      if(senderWallet===SOL_DESTINATION||senderWallet===USDT_DESTINATION){note.textContent='You entered the TAG receiving address. Enter your own sending wallet address—the wallet that sent the funds.';$('manual-sender-wallet').focus();return;}
      const price=asset==='SOL'?priceSol:priceUsd,scale=asset==='SOL'?9:6;
      if(!Number.isFinite(amount)||amount<=0||!price){note.textContent='Enter the exact amount sent.';return;}
      const total=Number(amount.toFixed(scale)),principal=Number((total/1.01).toFixed(scale)),fee=Number((total-principal).toFixed(scale));
      const tagAmount=Number((principal/price).toFixed(9));
      if(tagAmount<=0){note.textContent='The amount is too small to allocate TAG.';return;}
      submit.disabled=true;note.textContent='Uploading proof securely…';
      let path=null;
      try{
        const ext=file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'');
        path=session.user.id+'/'+crypto.randomUUID()+'.'+ext;
        const upload=await db.storage.from('payment-proofs').upload(path,file,{contentType:file.type,upsert:false});
        if(upload.error)throw upload.error;
        note.textContent='Saving your pending purchase…';
        const {data:settingsNow,error:settingsError}=await db.from('token_settings').select('price_sol_per_tag,price_usd_per_tag').eq('setting_key','current').single();
        if(settingsError)throw settingsError;
        const {data:request,error}=await db.from('purchase_requests').insert({
          user_id:session.user.id,payment_method:'manual_transfer',network:'solana',payment_asset:asset,
          amount:principal,fee_percent:1,fee_amount:fee,total_amount:total,
          price_sol_per_tag:settingsNow.price_sol_per_tag,price_usd_per_tag:settingsNow.price_usd_per_tag,
          requested_tag_amount:tagAmount,token_amount:null,is_simulated:false,status:'pending',
          transaction_reference:signature,sender_wallet:senderWallet,proof_path:path,manual_admin_verified:false
        }).select('id').single();
        if(error)throw error;
        proofForm.reset();note.textContent='Submitted successfully. Your payment is pending administrator review. TAG will only be credited after approval. Reference: '+request.id;
      }catch(error){
        if(path)await db.storage.from('payment-proofs').remove([path]).catch(()=>{});
        note.textContent=error.message||'Could not submit payment proof.';
      }finally{submit.disabled=false;}
    });

    if(testMode)say('Your account is ready. Connect to continue with your purchase.');
    else if(!saleEnabled)say('Purchases are temporarily paused. Do not send funds.',true);
    else if(pendingVerification)say('A payment is awaiting verification. Retry verification; do not send another payment.');

    if(button)button.addEventListener('click',async()=>{
      if(busy)return;
      if(testMode){
        if(paymentCompleted){
          testConnected=false;try{localStorage.removeItem(testConnectionKey());}catch{}
          say('Disconnected. Your submitted purchase remains in your purchase history.');calculate();return;
        }
        if(!testConnected){
          testConnected=true;try{localStorage.setItem(testConnectionKey(),'1');}catch{}
          say('Connected. Choose your purchase amount and tap Buy TAG.');calculate();return;
        }
      }
      if(pendingVerification){
        busy=true;calculate();button.textContent='Verifying payment…';
        try{await verifyPending();}catch(e){say((e.message||'Verification is pending.')+' Do not pay again.',true);}
        finally{busy=false;calculate();}
        return;
      }
      if(!saleEnabled&&!testMode){say('Purchases are temporarily paused. Do not send funds.',true);return;}
      const v=selected();
      if(!v.valid||v.tagAmount<=0){say('Enter a valid purchase amount.',true);return;}
      if(!testMode&&v.tagAmount<0.000000001){say('Purchase amount is too small.',true);return;}
      if(!testMode){
        const provider=window.phantom?.solana||window.solana;
        if(!provider?.isPhantom){say('Phantom wallet was not detected. Open this page in Phantom or a browser with Phantom installed.',true);return;}
      }
      busy=true;calculate();button.textContent=testMode?'Submitting purchase…':'Connecting wallet…';
      let purchaseId=null,signature=null,sender=null;
      try{
        let provider=null,solana=null,connection=null,spl=null,usdtAccounts=null;
        if(!testMode){
          provider=window.phantom?.solana||window.solana;
          const connected=await provider.connect();
          sender=connected.publicKey?.toString()||provider.publicKey?.toString();
          if(!sender)throw new Error('Could not read the connected Phantom wallet.');
          solana=window.solanaWeb3;
          if(!solana)throw new Error('Solana transaction library did not load. No payment was sent.');
          connection=new solana.Connection(solana.clusterApiUrl('mainnet-beta'),'confirmed');
          if(v.asset==='USDT'){
            spl=window.splToken||window.SplToken;
            if(!spl?.getAssociatedTokenAddressSync||!spl?.createTransferCheckedInstruction)throw new Error('Solana token tools did not load. No payment was sent.');
            const mint=new solana.PublicKey(USDT_MINT),owner=provider.publicKey,destinationOwner=new solana.PublicKey(USDT_DESTINATION);
            const sourceAta=spl.getAssociatedTokenAddressSync(mint,owner,false,spl.TOKEN_PROGRAM_ID,spl.ASSOCIATED_TOKEN_PROGRAM_ID);
            const destinationAta=spl.getAssociatedTokenAddressSync(mint,destinationOwner,false,spl.TOKEN_PROGRAM_ID,spl.ASSOCIATED_TOKEN_PROGRAM_ID);
            const [sourceInfo,destinationInfo]=await Promise.all([connection.getAccountInfo(sourceAta),connection.getAccountInfo(destinationAta)]);
            if(!sourceInfo)throw new Error('Your Phantom wallet does not have a Solana USDT token account. Fund it with official Solana USDT first.');
            if(!destinationInfo)throw new Error('The USDT receiving token account at the locked Bybit destination is not initialized yet. No purchase request or payment was created. Please contact TAG support or choose SOL.');
            usdtAccounts={mint,owner,sourceAta,destinationAta};
          }
        }
        const {data:purchase,error:insertError}=await db.from('purchase_requests').insert({
          user_id:session.user.id,payment_method:testMode?'simulated_test':'connected_wallet',
          network:'solana',payment_asset:v.asset,amount:0.000000001,
          requested_tag_amount:v.tagAmount,token_amount:null,is_simulated:testMode,status:'pending'
        }).select('id,total_amount,amount,fee_amount').single();
        if(insertError)throw insertError;purchaseId=purchase.id;

        if(testMode){
          paymentCompleted=true;
          say('Purchase submitted. '+fmt(purchase.amount,v.scale)+' '+v.asset+' plus '+fmt(purchase.fee_amount,v.scale)+' '+v.asset+' fee. Your TAG credit is awaiting administrator review.');
          return;
        }

        const latest=await connection.getLatestBlockhash('confirmed');
        let transaction;
        if(v.asset==='SOL'){
          const lamports=decimalToAtomic(purchase.total_amount,9);
          if(lamports>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('SOL payment exceeds the safe transaction limit.');
          transaction=new solana.Transaction({feePayer:provider.publicKey,recentBlockhash:latest.blockhash})
            .add(solana.SystemProgram.transfer({fromPubkey:provider.publicKey,toPubkey:new solana.PublicKey(SOL_DESTINATION),lamports:Number(lamports)}));
        }else{
          const {mint,owner,sourceAta,destinationAta}=usdtAccounts;
          const atomic=decimalToAtomic(purchase.total_amount,USDT_DECIMALS);
          transaction=new solana.Transaction({feePayer:owner,recentBlockhash:latest.blockhash})
            .add(spl.createTransferCheckedInstruction(sourceAta,mint,destinationAta,owner,atomic,USDT_DECIMALS,[],spl.TOKEN_PROGRAM_ID));
        }
        say('Review the '+v.asset+' transfer in Phantom. Confirm only after checking the TAG receiving wallet and exact total.');
        const sent=await provider.signAndSendTransaction(transaction);
        signature=typeof sent==='string'?sent:sent.signature;
        if(!signature)throw new Error('Phantom did not return a transaction signature.');
        pendingVerification={purchaseId,signature,sender,asset:v.asset};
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
        if(signature&&pendingVerification)say(message+' Transaction: '+signature+'. Do not pay again; retry verification.',true);
        else say(message+(purchaseId?' Your request is saved, but no verified payment was recorded.':''),true);
      }finally{busy=false;calculate();}
    });
  }catch(error){console.error('[TAG purchase page]',error);say(error?.message||'Could not load purchase information.',true);}
})();