// Shop contact. wa.me links need the number in international format without + or leading 0
export const WHATSAPP_DISPLAY = '0342-9861508';
export const whatsappLink = (text) =>
  `https://wa.me/923429861508${text ? `?text=${encodeURIComponent(text)}` : ''}`;

export const rs = (n) => `Rs ${Number(n || 0).toLocaleString('en-PK')}`;

export const date = (d, withTime = false) =>
  d
    ? new Date(d).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        ...(withTime && { hour: 'numeric', minute: '2-digit' }),
      })
    : '';

export const notes = (s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);

export const fromPrice = (p) => Math.min(...(p.variants || []).map((v) => v.price));

// "No. 01" — the brand's own numbering of the five perfumes
export const number = (p) => `No. ${String((p.sortOrder ?? 0) + 1).padStart(2, '0')}`;

export const STATUS_LABEL = {
  pending: 'Order placed',
  confirmed: 'Confirmed',
  shipped: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const PAYMENT_LABEL = { cod: 'Cash on delivery', safepay: 'Card (Safepay)', jazzcash_online: 'Online (JazzCash)', jazzcash: 'JazzCash transfer', easypaisa: 'Easypaisa transfer' };
export const PAYMENT_STATUS_LABEL = { unpaid: 'Not paid yet', awaiting_verification: 'Checking payment', paid: 'Paid' };

export const CITIES = [
  'Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Peshawar', 'Faisalabad', 'Multan', 'Gujranwala', 'Sialkot', 'Quetta',
  'Hyderabad', 'Abbottabad', 'Bahawalpur', 'Sargodha', 'Sukkur', 'Wah Cantt', 'Attock', 'Kamra', 'Jhelum', 'Mardan',
];
