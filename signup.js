(() => {
  'use strict';

  const form = document.getElementById('tag-signup-form');
  const submit = document.getElementById('signup-submit');
  const status = document.getElementById('signup-status');
  const password = document.getElementById('signup-password');
  const toggle = document.getElementById('signup-password-toggle');
  const slash = document.getElementById('signup-eye-slash');

  if (!form || !submit || !status) return;

  const setStatus = (message, type = '') => {
    status.textContent = message;
    status.className = 'signup-status' + (type ? ' ' + type : '');
  };

  toggle?.addEventListener('click', () => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    if (slash) slash.style.display = show ? 'none' : '';
    toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    toggle.setAttribute('aria-pressed', String(show));
  });

  const TAG_SITE_URL = 'https://trademonarchcodes.github.io/tag-crypto-platform/';

  let client;
  const getClient = () => {
    if (client) return client;
    if (!window.TAG_SUPABASE_URL || !window.TAG_SUPABASE_PUBLISHABLE_KEY) {
      throw new Error('The account service configuration is missing. Please contact TAG support.');
    }
    if (!window.supabase?.createClient) {
      throw new Error('The secure signup library did not load. Check your connection, refresh the page, and try again.');
    }
    client = window.supabase.createClient(
      window.TAG_SUPABASE_URL,
      window.TAG_SUPABASE_PUBLISHABLE_KEY
    );
    return client;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;

    if (!form.reportValidity()) return;

    const fullName = form.elements.namedItem('full_name').value.trim();
    const email = form.elements.namedItem('email').value.trim().toLowerCase();
    const newPassword = password.value;

    if (fullName.length < 2) {
      setStatus('Please enter your full name.', 'error');
      return;
    }
    if (newPassword.length < 8) {
      setStatus('Your password must contain at least 8 characters.', 'error');
      return;
    }

    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    submit.textContent = 'Creating account…';
    setStatus('Connecting securely and creating your TAG account…');

    try {
      const supabase = getClient();
      const emailRedirectTo = new URL('member.html', TAG_SITE_URL).href;
      const { data, error } = await supabase.auth.signUp({
        email,
        password: newPassword,
        options: {
          data: { full_name: fullName },
          emailRedirectTo
        }
      });

      if (error) throw error;

      if (data?.session) {
        setStatus('Your account has been created. Opening your member dashboard…', 'success');
        submit.textContent = 'Account created';
        window.location.assign(new URL('member.html', document.baseURI).href);
        return;
      }

      const successUrl = new URL('signup-success.html', TAG_SITE_URL);
      successUrl.searchParams.set('email', email);
      window.location.replace(successUrl.href);
      return;
    } catch (error) {
      let message = error?.message || 'We could not create your account. Please try again.';
      if (/already registered|already exists|user already/i.test(message)) {
        message = 'An account with this email may already exist. Try logging in or use Forgot password.';
      }
      setStatus(message, 'error');
      submit.disabled = false;
      submit.removeAttribute('aria-busy');
      submit.innerHTML = 'Try again <span aria-hidden="true">↗</span>';
    }
  });
})();