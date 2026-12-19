(()=>{
const formValue=(form,name)=>form.elements.namedItem(name)?.value?.trim?.() ?? form.elements.namedItem(name)?.value ?? '';
const msg=(s,bad=false)=>{const el=document.querySelector('[data-auth-message]');if(el){el.textContent=s;el.classList.toggle('error',bad)}};
// Password visibility is a local UI feature and must work even if the auth SDK is unavailable.
document.querySelectorAll('[data-password-toggle]').forEach(t=>t.addEventListener('click',()=>{const input=t.closest('.password-field')?.querySelector('input');if(!input)return;const reveal=input.type==='password';input.type=reveal?'text':'password';const open=t.querySelector('[data-eye-open]');const closed=t.querySelector('[data-eye-closed]');if(open)open.style.display=reveal?'none':'';if(closed)closed.style.display=reveal?'':'none';t.setAttribute('aria-label',reveal?'Hide password':'Show password');t.setAttribute('aria-pressed',String(reveal));}));
if(!window.supabase?.createClient||!window.TAG_SUPABASE_URL||!window.TAG_SUPABASE_PUBLISHABLE_KEY){msg('The secure signup service could not load. Check your internet connection and refresh the page.',true);return;}
const db=window.supabase.createClient(window.TAG_SUPABASE_URL,window.TAG_SUPABASE_PUBLISHABLE_KEY);window.tagSupabase=db;
const base='/tag-crypto-platform/';
const redirect=(page)=>location.origin+base+page;
async function go(user){const {data,error}=await db.from('user_roles').select('role').eq('user_id',user.id);if(error)throw error;location.replace(data?.some(x=>x.role==='admin')?'admin.html':'member.html')}
let f=document.querySelector('#tag-login-form');
if(f)f.addEventListener('submit',async e=>{e.preventDefault();const b=f.querySelector('button[type="submit"]');b.disabled=true;msg('Signing in…');try{const {data,error}=await db.auth.signInWithPassword({email:formValue(f,'email'),password:formValue(f,'password')});if(error)throw error;await go(data.user)}catch(x){msg(x.message||'Login failed. Please try again.',true);b.disabled=false}});
f=document.querySelector('#tag-signup-form');
if(f)f.addEventListener('submit',async e=>{e.preventDefault();const b=f.querySelector('button[type="submit"]');b.disabled=true;msg('Creating your account…');try{const fullName=formValue(f,'full_name');const email=formValue(f,'email');const password=formValue(f,'password');const {data,error}=await db.auth.signUp({email,password,options:{data:{full_name:fullName},emailRedirectTo:redirect('member.html')}});if(error)throw error;if(data.session){msg('Account created. Opening your dashboard…');await go(data.user)}else{msg('Account created. Please check your email and confirm your address before logging in.')}}catch(x){msg(x.message||'Registration failed. Please try again.',true)}finally{b.disabled=false}});
f=document.querySelector('#tag-reset-form');
if(f)f.addEventListener('submit',async e=>{e.preventDefault();try{const {error}=await db.auth.resetPasswordForEmail(formValue(f,'email'),{redirectTo:redirect('reset-password.html')});if(error)throw error;msg('If an account exists, a reset email has been sent.')}catch(x){msg(x.message,true)}});
f=document.querySelector('#tag-new-password-form');
if(f)f.addEventListener('submit',async e=>{e.preventDefault();try{const {error}=await db.auth.updateUser({password:formValue(f,'password')});if(error)throw error;msg('Password updated.');setTimeout(()=>location.replace('member.html'),900)}catch(x){msg(x.message,true)}});
const out=document.querySelector('[data-tag-signout]');if(out)out.addEventListener('click',async()=>{await db.auth.signOut();location.replace('login.html')});
})();