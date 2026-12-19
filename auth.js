(()=> {
const formValue=(form,name)=>form.elements.namedItem(name)?.value?.trim?.() ?? form.elements.namedItem(name)?.value ?? '';
const msg=(s,bad=false)=>{const el=document.querySelector('[data-auth-message]');if(el){el.textContent=s;el.classList.toggle('error',bad)}};
document.querySelectorAll('[data-password-toggle]').forEach(t=>t.addEventListener('click',()=>{
 const input=t.closest('.password-field')?.querySelector('input');if(!input)return;
 const reveal=input.type==='password';input.type=reveal?'text':'password';
 const slash=t.querySelector('[data-eye-slash]');if(slash)slash.hidden=reveal;
 t.setAttribute('aria-label',reveal?'Hide password':'Show password');t.setAttribute('aria-pressed',String(reveal));
}));
const TAG_SITE_URL='https://tagfuturecoin.pages.dev/';
const redirect=page=>new URL(page,TAG_SITE_URL).href;
const ready=()=>Boolean(window.supabase?.createClient&&window.TAG_SUPABASE_URL&&window.TAG_SUPABASE_PUBLISHABLE_KEY);
let db=null;
if(ready()){db=window.supabase.createClient(window.TAG_SUPABASE_URL,window.TAG_SUPABASE_PUBLISHABLE_KEY);window.tagSupabase=db}
async function go(user){
 const {data,error}=await db.from('user_roles').select('role').eq('user_id',user.id);
 if(error)throw error;
 location.replace(data?.some(x=>x.role==='admin')?'admin.html':'member.html');
}
let f=document.querySelector('#tag-signup-form');
if(f)f.addEventListener('submit',async e=>{
 e.preventDefault();
 const b=f.querySelector('button[type="submit"]');
 if(b){b.disabled=true;b.textContent='Creating account…';b.setAttribute('aria-busy','true')}
 msg('Creating your secure TAG account…');
 try{
  if(!db)throw new Error('The signup service did not load. Check your internet connection, then refresh and try again.');
  const fullName=formValue(f,'full_name');
  const email=formValue(f,'email');
  const password=formValue(f,'password');
  const {data,error}=await db.auth.signUp({email,password,options:{data:{full_name:fullName},emailRedirectTo:redirect('member.html')}});
  if(error)throw error;
  if(data.session){
   msg('Account created successfully. Opening your dashboard…');
   if(b)b.textContent='Account created';
   await go(data.user);
  }else{
   msg('Account created successfully. Check your email and confirm your address before logging in.');
   if(b){b.textContent='Account created';b.disabled=true;b.removeAttribute('aria-busy')}
  }
 }catch(x){
  msg(x?.message||'We could not create your account. Please try again.',true);
  if(b){b.disabled=false;b.textContent='Create account ↗';b.removeAttribute('aria-busy')}
 }
});
f=document.querySelector('#tag-login-form');
if(f)f.addEventListener('submit',async e=>{
 e.preventDefault();const b=f.querySelector('button[type="submit"]');
 if(b){b.disabled=true;b.textContent='Logging in…'}
 msg('Signing in…');
 try{
  if(!db)throw new Error('The login service did not load. Check your internet connection and refresh.');
  const {data,error}=await db.auth.signInWithPassword({email:formValue(f,'email'),password:formValue(f,'password')});
  if(error)throw error;await go(data.user);
 }catch(x){msg(x?.message||'Login failed. Please try again.',true);if(b){b.disabled=false;b.textContent='Log in ↗'}}
});
f=document.querySelector('#tag-reset-form');
if(f)f.addEventListener('submit',async e=>{
 e.preventDefault();
 try{if(!db)throw new Error('The password reset service did not load. Refresh and try again.');const {error}=await db.auth.resetPasswordForEmail(formValue(f,'email'),{redirectTo:redirect('reset-password.html')});if(error)throw error;msg('If an account exists, a reset email has been sent.')}
 catch(x){msg(x?.message||'Password reset failed.',true)}
});
f=document.querySelector('#tag-new-password-form');
if(f)f.addEventListener('submit',async e=>{
 e.preventDefault();
 try{if(!db)throw new Error('The password service did not load. Refresh and try again.');const {error}=await db.auth.updateUser({password:formValue(f,'password')});if(error)throw error;msg('Password updated.');setTimeout(()=>location.replace('member.html'),900)}
 catch(x){msg(x?.message||'Password update failed.',true)}
});
const out=document.querySelector('[data-tag-signout]');
if(out&&db)out.addEventListener('click',async()=>{await db.auth.signOut();location.replace('login.html')});
if(!db&&!document.querySelector('#tag-signup-form'))msg('The secure account service could not load. Check your connection and refresh.',true);
})();