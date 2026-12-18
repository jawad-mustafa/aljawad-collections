// Shop-wide settings, read from .env with sensible defaults
module.exports = {
  shippingFee: Number(process.env.SHIPPING_FEE ?? 250),
  freeShippingOver: Number(process.env.FREE_SHIPPING_OVER ?? 5000),
  payment: {
    accountTitle: process.env.ACCOUNT_TITLE || 'Jawad Mustafa',
    jazzcash: process.env.JAZZCASH_NUMBER || '0342-9861508',
    easypaisa: process.env.EASYPAISA_NUMBER || '0342-9861508',
  },
  // safepay = Safepay card checkout; jazzcash_online = JazzCash hosted checkout (wallet or card);
  // jazzcash/easypaisa = manual transfer with transaction ID
  paymentMethods: ['cod', 'safepay', 'jazzcash_online', 'jazzcash', 'easypaisa'],
  onlineMethods: ['safepay', 'jazzcash_online'],
  orderStatuses: ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'],
};
