const store = require('./store');

module.exports = {
  createPaymentRequest: (params) => store.createPaymentRequest(params),
  finalizePaidOrder: (order) => store.finalizePaidOrder(order)
};
