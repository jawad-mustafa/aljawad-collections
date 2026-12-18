/**
 * JazzCash Hosted Checkout (Page Redirection).
 *
 * 1. Our server builds the payment fields and signs them with pp_SecureHash.
 * 2. The browser posts those fields to JazzCash, where the customer pays by wallet or card.
 * 3. JazzCash posts the result back to pp_ReturnURL. We check its pp_SecureHash before trusting it.
 *
 * Secure hash: take every non-empty field whose name starts with "pp" (except pp_SecureHash),
 * sort the names alphabetically, join the values with "&", put the Integrity Salt and "&" in front,
 * then HMAC-SHA256 that text with the Integrity Salt as the key.
 */
const crypto = require('crypto');

const cfg = () => ({
  merchantId: process.env.JAZZCASH_MERCHANT_ID,
  password: process.env.JAZZCASH_PASSWORD,
  salt: process.env.JAZZCASH_INTEGRITY_SALT,
  sandbox: process.env.JAZZCASH_MODE !== 'live',
  txnType: process.env.JAZZCASH_TXN_TYPE || '', // '' lets the customer choose on JazzCash's page; or MWALLET / MPAY
  backendUrl: (process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, ''),
});

const isConfigured = () => {
  const c = cfg();
  return Boolean(c.merchantId && c.password && c.salt);
};

const checkoutUrl = () =>
  cfg().sandbox
    ? 'https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/'
    : 'https://payments.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/';

function secureHash(fields, salt = cfg().salt) {
  const keys = Object.keys(fields)
    .filter((k) => /^pp/i.test(k) && k !== 'pp_SecureHash' && fields[k] !== undefined && fields[k] !== null && String(fields[k]) !== '')
    .sort();
  const message = [salt, ...keys.map((k) => String(fields[k]))].join('&');
  return crypto.createHmac('sha256', salt).update(message, 'utf8').digest('hex').toUpperCase();
}

function verify(fields) {
  if (!fields?.pp_SecureHash) return false;
  const expected = Buffer.from(secureHash(fields));
  const received = Buffer.from(String(fields.pp_SecureHash).toUpperCase());
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

// yyyyMMddHHmmss in Pakistan time, as JazzCash expects
function pkTime(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  return `${parts.year}${parts.month}${parts.day}${parts.hour === '24' ? '00' : parts.hour}${parts.minute}${parts.second}`;
}

/** Builds the signed form for one payment attempt. Returns { url, fields, txnRef }. */
function buildPayment(order) {
  const c = cfg();
  const now = new Date();
  const txnRef = `T${pkTime(now)}${crypto.randomInt(100, 999)}`; // unique for every attempt
  const fields = {
    pp_Version: '1.1',
    pp_TxnType: c.txnType,
    pp_Language: 'EN',
    pp_MerchantID: c.merchantId,
    pp_SubMerchantID: '',
    pp_Password: c.password,
    pp_BankID: '',
    pp_ProductID: '',
    pp_TxnRefNo: txnRef,
    pp_Amount: String(order.total * 100), // in paisa
    pp_TxnCurrency: 'PKR',
    pp_TxnDateTime: pkTime(now),
    pp_BillReference: order.orderNumber.replace(/[^A-Za-z0-9]/g, ''),
    pp_Description: `Al Jawad Collections order ${order.orderNumber}`,
    pp_TxnExpiryDateTime: pkTime(new Date(now.getTime() + 24 * 60 * 60 * 1000)),
    pp_ReturnURL: `${c.backendUrl}/api/payments/jazzcash/return`,
    ppmpf_1: '',
    ppmpf_2: '',
    ppmpf_3: '',
    ppmpf_4: '',
    ppmpf_5: '',
  };
  fields.pp_SecureHash = secureHash(fields, c.salt);
  return { url: checkoutUrl(), fields, txnRef };
}

module.exports = { isConfigured, buildPayment, verify, secureHash, pkTime, isSandbox: () => cfg().sandbox };
