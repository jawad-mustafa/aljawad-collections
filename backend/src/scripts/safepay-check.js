// npm run safepay:check
// Checks the Safepay keys in .env by creating a real Rs 10 test payment session (nothing is charged),
// and prints a checkout link you can open to see Safepay's payment page.
require('dotenv').config();
const safepay = require('../config/safepay');

(async () => {
  const mode = process.env.SAFEPAY_MODE === 'live' ? 'LIVE (real payments)' : 'SANDBOX (test cards only)';
  console.log(`\nSafepay mode: ${mode}\n`);
  let failed = false;
  for (const key of ['SAFEPAY_API_KEY', 'SAFEPAY_SECRET_KEY']) {
    const v = process.env[key] || '';
    if (!v) { console.log(`  ✗ ${key} is empty`); failed = true; }
    else if (v !== v.trim()) { console.log(`  ✗ ${key} has a space before or after it: remove it`); failed = true; }
    else console.log(`  ✓ ${key} is set (${v.length} characters)`);
  }
  if (failed) {
    console.log('\nFill both keys from the Safepay dashboard (Developer > API), save .env and run again.\n');
    process.exit(1);
  }
  try {
    const backend = (process.env.BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');
    const client = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');
    const { url, tracker } = await safepay.createCheckout(
      { orderNumber: 'AJC-KEYTEST', total: 10 },
      { redirectUrl: `${backend}/api/payments/safepay/return/AJC-KEYTEST`, cancelUrl: `${client}/` }
    );
    console.log(`  ✓ Keys work: Safepay created test session ${tracker}`);
    const status = await safepay.fetchStatus(tracker);
    console.log(`  ✓ Status lookup works (state: ${status.state})`);
    console.log(`\n  Open this link to see the Safepay payment page (Rs 10, test only):\n  ${url}\n`);
    console.log('All good. Restart the backend and "Pay by debit or credit card" will appear at checkout.\n');
  } catch (err) {
    console.log(`  ✗ Safepay refused the request: ${safepay.errorMessage(err)}`);
    console.log('    Hint: check that you copied the SANDBOX keys (Test Mode on in the dashboard), and that');
    console.log('    SAFEPAY_API_KEY is the API key and SAFEPAY_SECRET_KEY is the Secret key, not swapped.\n');
    process.exit(1);
  }
})();
