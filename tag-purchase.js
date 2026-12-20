(async () => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = window.tagSupabase;
  const say = message => { const el = $('purchase-status'); if (el) el.textContent = message; };
  const fmt = value => Number(value || 0).toFixed(6);

  try {
    if (!db) throw new Error('Secure account service is unavailable. Refresh and try again.');
    const { data: { session }, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) { location.replace('login.html'); return; }

    const { data: settings, error } = await db
      .from('token_settings')
      .select('price_sol_per_tag,sale_enabled')
      .eq('setting_key', 'current')
      .single();
    if (error) throw error;

    const priceSol = Number(settings.price_sol_per_tag || 0);
    const quantity = $('tag-quantity');
    const button = $('connect-wallet-pay');
    const status = $('purchase-status');

    const calculate = () => {
      const amount = Math.max(0, Number(quantity?.value || 0));
      const principal = amount * priceSol;
      const fee = principal * 0.01;
      const total = principal + fee;
      if ($('purchase-principal')) $('purchase-principal').textContent = fmt(principal) + ' SOL';
      if ($('purchase-fee')) $('purchase-fee').textContent = fmt(fee) + ' SOL';
      if ($('purchase-total')) $('purchase-total').textContent = fmt(total) + ' SOL';
    };

    quantity?.addEventListener('input', calculate);
    calculate();

    if (button) {
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
      button.textContent = 'Purchases temporarily paused';
    }
    if (status) status.textContent = settings.sale_enabled
      ? 'Purchases are not yet available through this page. TAG will reopen payments after the token and wallet verification flow have passed testing.'
      : 'Purchases are temporarily paused. Do not send SOL or submit a payment. Your member account remains active.';
  } catch (error) {
    console.error('[TAG purchase page]', error);
    say(error?.message || 'Could not load the purchase information.');
  }
})();
