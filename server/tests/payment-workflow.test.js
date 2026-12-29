const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');

let existingOrder;
const orderModel = {
  create: async (order) => {
    existingOrder = order;
    return order;
  },
  findById: async () => existingOrder
};
const menuItemModel = {
  findById: async (id) => ({
    _id: id,
    name: 'Test meal',
    price: 100,
    isAvailable: true
  })
};

const orderControllerPath = path.resolve(__dirname, '../controllers/orderController.js');
const originalLoad = Module._load;

Module._load = function (request, parent, isMain) {
  if (parent.filename === orderControllerPath && request === '../models/Order') return orderModel;
  if (parent.filename === orderControllerPath && request === '../models/MenuItem') return menuItemModel;
  return originalLoad.call(this, request, parent, isMain);
};

const orderController = require('../controllers/orderController');
Module._load = originalLoad;

const response = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  }
});

test('creates an unpaid Payoneer order and returns the configured public payment link', async () => {
  const previousPaymentUrl = process.env.PAYONEER_PAYMENT_URL;
  process.env.PAYONEER_PAYMENT_URL = 'https://link.payoneer.com/test-link';
  const res = response();

  try {
    await orderController.createOrder({
      body: {
        type: 'Takeaway',
        items: [{ menuItemId: 'menu-item', quantity: 2 }]
      },
      user: { _id: 'customer-id' }
    }, res);
  } finally {
    if (previousPaymentUrl === undefined) delete process.env.PAYONEER_PAYMENT_URL;
    else process.env.PAYONEER_PAYMENT_URL = previousPaymentUrl;
  }

  assert.equal(res.statusCode, 201);
  assert.equal(existingOrder.paymentStatus, 'Unpaid');
  assert.equal(existingOrder.paymentMethod, 'Payoneer');
  assert.equal(res.body.total, 200);
  assert.equal(res.body.paymentUrl, 'https://link.payoneer.com/test-link');
});

test('does not allow unpaid orders to advance to preparation', async () => {
  existingOrder = {
    status: 'Pending',
    paymentMethod: 'Payoneer',
    paymentStatus: 'Unpaid',
    save: async function () {}
  };
  const res = response();

  await orderController.updateOrderStatus({
    params: { id: 'order-id' },
    body: { status: 'Preparing' }
  }, res);

  assert.equal(res.statusCode, 400);
  assert.equal(existingOrder.status, 'Pending');
});

test('records which manager manually verified payment', async () => {
  existingOrder = {
    status: 'Pending',
    paymentMethod: 'Payoneer',
    paymentStatus: 'Unpaid',
    save: async function () {}
  };
  const res = response();

  await orderController.confirmOrderPayment({
    params: { id: 'order-id' },
    user: { _id: 'manager-id' }
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(existingOrder.paymentStatus, 'Paid');
  assert.equal(existingOrder.paymentVerifiedBy, 'manager-id');
  assert.ok(existingOrder.paymentVerifiedAt instanceof Date);
});
