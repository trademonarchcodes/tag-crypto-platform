(() => {
  'use strict';
  const SITE_URL = 'https://tagfuturecoin.pages.dev/';
  const $ = (selector, root=document) => root.querySelector(selector);
  const setStatus = (message, type='') => {
    const el = $('[data-auth-message]') || $('#signup-status');
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('error', type === 'error');
    el.classList.toggle('success', type === 'success');
  };
  const value = (form, name) => String(form.elements.namedItem(name)?.value || '').trim();
  const rawValue = (form, name) => String(form.elements.namedItem(name)?.value || '');
  const setBusy = (button, busy, label) => {
    if (!button) return;
    button.disabled = busy;
    button.setAttribute('aria-busy', String(busy));
    if (label) button.textContent = label;
  };
  document.querySelectorAll('button.password-toggle, [data-password-toggle], #signup-password-toggle').forEach(button => {
    button.addEventListener('click', () => {
      const input = button.closest('label')?.querySelector('input[type="password"], input[type="text"]');
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      const slash = button.querySelector('[data-eye-slash], #signup-eye-slash');
      if (slash) slash.style.display = show ? 'none' : '';
      button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      button.setAttribute('aria-pressed', String(show));
    });
  });

  let db = null;
  try {
    if (!window.supabase?.createClient) throw new Error('Secure sign-in library did not load. Check your connection and refresh.');
    if (!window.TAG_SUPABASE_URL || !window.TAG_SUPABASE_PUBLISHABLE_KEY) throw new Error('Account service configuration is missing.');
    db = window.supabase.createClient(window.TAG_SUPABASE_URL, window.TAG_SUPABASE_PUBLISHABLE_KEY);
    window.tagSupabase = db;
  } catch (error) {
    console.error('[TAG] Supabase setup:', error);
    if ($('#tag-login-form') || $('#tag-signup-form') || $('#tag-reset-form') || $('#tag-new-password-form')) setStatus(error.message, 'error');
  }

  async function destinationFor(user) {
    const { data, error } = await db.from('user_roles').select('role').eq('user_id', user.id);
    if (error) throw new Error('Your account is signed in, but permissions could not be checked. Please contact TAG support.');
    return data?.some(row => row.role === 'admin') ? 'admin.html' : 'member.html';
  }

  const signup = $('#tag-signup-form');
  if (signup) signup.addEventListener('submit', async event => {
    event.preventDefault();
    if (!signup.reportValidity()) return;
    const button = signup.querySelector('button[type="submit"]');
    const fullName = value(signup, 'full_name');
    const email = value(signup, 'email').toLowerCase();
    const password = rawValue(signup, 'password');
    if (fullName.length < 2) return setStatus('Please enter your full name.', 'error');
    if (password.length < 8) return setStatus('Password must be at least 8 characters.', 'error');
    if (!db) return setStatus('Account service is unavailable. Refresh the page and try again.', 'error');
    setBusy(button, true, 'Creating account…');
    setStatus('Creating your secure TAG account…');
    try {
      const { data, error } = await db.auth.signUp({
        email, password,
        options: { data: { full_name: fullName }, emailRedirectTo: new URL('member.html', SITE_URL).href }
      });
      if (error) throw error;
      if (data.session && data.user) {
        setStatus('Account created. Opening your dashboard…', 'success');
        const page = await destinationFor(data.user);
        window.location.assign(new URL(page, SITE_URL).href);
      } else {
        const success = new URL('signup-success.html', SITE_URL);
        success.searchParams.set('email', email);
        window.location.assign(success.href);
      }
    } catch (error) {
      const message = /already registered|already exists|user already/i.test(error.message || '')
        ? 'An account with this email may already exist. Log in or use Forgot password.'
        : (error.message || 'We could not create your account. Please try again.');
      setStatus(message, 'error');
      setBusy(button, false, 'Create account ↗');
    }
  });

  const login = $('#tag-login-form');
  if (login) login.addEventListener('submit', async event => {
    event.preventDefault();
    if (!login.reportValidity()) return;
    const button = login.querySelector('button[type="submit"]');
    if (!db) return setStatus('Login service is unavailable. Refresh the page and try again.', 'error');
    setBusy(button, true, 'Signing in…');
    setStatus('Checking your account…');
    try {
      const { data, error } = await db.auth.signInWithPassword({ email: value(login, 'email').toLowerCase(), password: rawValue(login, 'password') });
      if (error) throw error;
      const page = await destinationFor(data.user);
      window.location.assign(new URL(page, SITE_URL).href);
    } catch (error) {
      setStatus(error.message || 'Login failed. Check your details and try again.', 'error');
      setBusy(button, false, 'Log in ↗');
    }
  });

  const reset = $('#tag-reset-form');
  if (reset) reset.addEventListener('submit', async event => {
    event.preventDefault();
    if (!reset.reportValidity()) return;
    const button = reset.querySelector('button[type="submit"]');
    if (!db) return setStatus('Password recovery is unavailable. Refresh and try again.', 'error');
    setBusy(button, true, 'Sending…');
    try {
      const { error } = await db.auth.resetPasswordForEmail(value(reset, 'email').toLowerCase(), { redirectTo: new URL('reset-password.html', SITE_URL).href });
      if (error) throw error;
      setStatus('If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.', 'success');
      setBusy(button, false, 'Send reset link ↗');
    } catch (error) {
      setStatus(error.message || 'Could not send the reset email.', 'error');
      setBusy(button, false, 'Try again ↗');
    }
  });

  const newPassword = $('#tag-new-password-form');
  if (newPassword) newPassword.addEventListener('submit', async event => {
    event.preventDefault();
    if (!newPassword.reportValidity()) return;
    const button = newPassword.querySelector('button[type="submit"]');
    if (!db) return setStatus('Password service is unavailable. Refresh and try again.', 'error');
    const password = rawValue(newPassword, 'password');
    if (password.length < 8) return setStatus('Password must be at least 8 characters.', 'error');
    setBusy(button, true, 'Updating…');
    try {
      const { error } = await db.auth.updateUser({ password });
      if (error) throw error;
      setStatus('Your password has been updated. You can now log in.', 'success');
      setTimeout(() => window.location.assign(new URL('login.html', SITE_URL).href), 1200);
    } catch (error) {
      setStatus(error.message || 'Could not update your password.', 'error');
      setBusy(button, false, 'Update password ↗');
    }
  });

  document.querySelectorAll('[data-tag-signout]').forEach(button => button.addEventListener('click', async () => {
    if (!db) return setStatus('Sign-out service is unavailable. Refresh and try again.', 'error');
    button.disabled = true;
    try {
      const { error } = await db.auth.signOut();
      if (error) throw error;
      window.location.replace(new URL('login.html', SITE_URL).href);
    } catch (error) {
      button.disabled = false;
      setStatus(error.message || 'Could not sign out. Please try again.', 'error');
    }
  }));
})();
