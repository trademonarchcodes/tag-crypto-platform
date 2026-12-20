(async()=>{
'use strict';
const $=id=>document.getElementById(id),db=window.tagSupabase,connect=$('connect-solana'),disconnect=$('disconnect-solana'),status=$('wallet-connect-status');
if(!connect||!db)return;
let provider=null,connectedAddress=null;
const say=t=>{if(status)status.textContent=t;};
const short=a=>a?a.slice(0,6)+'…'+a.slice(-6):'';
function getProvider(){return window.phantom?.solana||window.solana||null;}
function render(address){
 connectedAddress=address||null;
 const panel=$('connected-wallet'),label=$('connected-address');
 if(panel)panel.hidden=!address;if(label)label.textContent=address||'';
 if(disconnect)disconnect.hidden=!address;
 if(connect)connect.textContent=address?'Wallet connected':'Connect Solana wallet';
}
async function persist(address){
 const {data:{user},error:ue}=await db.auth.getUser();if(ue||!user)throw new Error('Please sign in again before linking a wallet.');
 const {data:existing,error:se}=await db.from('wallets').select('id').eq('user_id',user.id).eq('network','solana').eq('address',address).maybeSingle();
 if(se)throw se;
 if(!existing){const {error}=await db.from('wallets').insert({user_id:user.id,network:'solana',address,label:provider?.isPhantom?'Phantom':'Solana wallet',verification_status:'unverified'});if(error)throw error;}
}
async function connectWallet(){
 provider=getProvider();
 if(!provider){say('No compatible Solana wallet was detected. Install Phantom, then reopen this page in its browser or on a supported desktop browser.');return;}
 connect.disabled=true;say('Waiting for wallet approval…');
 try{
  const result=await provider.connect();
  const address=result?.publicKey?.toString?.()||provider.publicKey?.toString?.();
  if(!address)throw new Error('The wallet did not return a public address.');
  await persist(address);render(address);say('Wallet linked to your TAG account: '+short(address)+'. Status: unverified. No payment was sent.');
 }catch(e){if(e?.code===4001)say('Wallet connection was cancelled.');else say(e.message||'Could not connect this wallet.');}
 finally{connect.disabled=false;}
}
connect.addEventListener('click',connectWallet);
disconnect?.addEventListener('click',async()=>{
 try{if(provider?.disconnect)await provider.disconnect();render(null);say('Wallet disconnected from this browser. Your saved account record remains visible to you.');}
 catch(e){say(e.message||'Could not disconnect wallet.');}
});
try{
 const {data:{session}}=await db.auth.getSession();if(!session)return;
 const {data:rows,error}=await db.from('wallets').select('address,network,verification_status,created_at').eq('user_id',session.user.id).eq('network','solana').order('created_at',{ascending:false});
 if(error)throw error;
 const list=$('wallet-records');if(list){list.replaceChildren();if(!rows?.length){const p=document.createElement('p');p.textContent='No wallet records linked yet.';list.append(p);}else rows.forEach(row=>{const item=document.createElement('div');item.className='personal-row';const left=document.createElement('span');left.textContent=short(row.address)+' · Solana';const right=document.createElement('strong');right.textContent=row.verification_status||'unverified';item.append(left,right);list.append(item);});}
 provider=getProvider();const addr=provider?.publicKey?.toString?.();if(addr){render(addr);say('Wallet is already connected in this browser.');}
}catch(e){say(e.message||'Could not load wallet records.');}
})();