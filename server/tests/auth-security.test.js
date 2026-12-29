const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const jwt = require('jsonwebtoken');
const express = require('express');
const { authRateLimit } = require('../middleware/security');

let storedUser;
const userModel = {
  findOne: async ({ email }) => storedUser?.email === email ? storedUser : null,
  create: async (user) => {
    storedUser = { ...user, _id: 'security-test-user-id' };
    return storedUser;
  }
};
const bcrypt = {
  hash: async (password) => `hashed:${password}`,
  compare: async (password, hashedPassword) => hashedPassword === `hashed:${password}`
};

const authControllerPath = path.resolve(__dirname, '../controllers/authController.js');
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent.filename === authControllerPath && request === '../models/User') return userModel;
  if (parent.filename === authControllerPath && request === 'bcryptjs') return bcrypt;
  return originalLoad.call(this, request, parent, isMain);
};
const authController = require('../controllers/authController');
Module._load = originalLoad;

const makeResponse = () => ({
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

test('registration rejects short passwords and malformed emails', async () => {
  storedUser = null;
  const shortPasswordResponse = makeResponse();
  await authController.register({
    body: { name: 'Test User', email: 'user@example.com', password: 'short123' }
  }, shortPasswordResponse);
  assert.equal(shortPasswordResponse.statusCode, 400);
  assert.equal(storedUser, null);

  const malformedEmailResponse = makeResponse();
  await authController.register({
    body: { name: 'Test User', email: 'not-an-email', password: 'A sufficiently long password' }
  }, malformedEmailResponse);
  assert.equal(malformedEmailResponse.statusCode, 400);
  assert.equal(storedUser, null);
});

test('registration creates a customer and issues a constrained one-day JWT', async () => {
  storedUser = null;
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'unit-test-only-random-secret-with-more-than-32-bytes';
  const res = makeResponse();

  try {
    await authController.register({
      body: {
        name: '  Test User  ',
        email: ' USER@example.com ',
        password: 'A sufficiently long password'
      }
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(storedUser.email, 'user@example.com');
    assert.equal(storedUser.name, 'Test User');
    assert.equal(storedUser.role, 'customer');
    const claims = jwt.verify(res.body.token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      audience: 'meatmunchers-mobile',
      issuer: 'meatmunchers-app2-api'
    });
    assert.equal(claims.id, 'security-test-user-id');
    assert.ok(claims.exp - claims.iat <= 24 * 60 * 60);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test('authentication rate limiter rejects attempts after the configured threshold', async () => {
  const app = express();
  app.use(authRateLimit);
  app.get('/', (req, res) => res.sendStatus(204));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  try {
    const port = server.address().port;
    const statuses = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const response = await fetch(`http://127.0.0.1:${port}/`);
      statuses.push(response.status);
    }

    assert.deepEqual(statuses.slice(0, 10), Array(10).fill(204));
    assert.equal(statuses[10], 429);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
