require('dotenv').config();

const port = process.env.PORT || 5000;
const loginUrl = process.env.AUTH_DEMO_API_URL || `http://127.0.0.1:${port}/api/auth/login`;
const managerAccount = {
  email: process.env.AUTH_DEMO_EMAIL,
  password: process.env.AUTH_DEMO_PASSWORD
};

async function main() {
  if (!managerAccount.email || !managerAccount.password) {
    throw new Error('Set AUTH_DEMO_EMAIL and AUTH_DEMO_PASSWORD in the server environment to run the order report.');
  }

  const loginResponse = await fetch(loginUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(managerAccount)
  });

  let loginResult;
  try {
    loginResult = await loginResponse.json();
  } catch (error) {
    throw new Error(`Login returned an invalid response (${loginResponse.status}).`);
  }

  if (!loginResponse.ok) {
    throw new Error(`Manager login failed: ${loginResult.message || loginResponse.statusText}`);
  }

  if (!loginResult.token) {
    throw new Error('Manager login response did not include an authentication token.');
  }
  if (loginResult.user?.role !== 'manager') {
    throw new Error('The configured demo account must have the manager role.');
  }

  const ordersResponse = await fetch(loginUrl.replace(/\/auth\/login\/?$/, '/orders'), {
    headers: { Authorization: `Bearer ${loginResult.token}` }
  });

  let orders;
  try {
    orders = await ordersResponse.json();
  } catch (error) {
    throw new Error(`Orders endpoint returned an invalid response (${ordersResponse.status}).`);
  }

  if (!ordersResponse.ok) {
    throw new Error(`Could not retrieve orders: ${orders.message || ordersResponse.statusText}`);
  }

  if (!Array.isArray(orders)) {
    throw new Error('Orders endpoint response was not a list.');
  }

  if (orders.length === 0) {
    console.log('No orders have been placed yet.');
    return;
  }

  for (const order of orders) {
    const customer = order.userId;
    if (!customer || !customer._id || !customer.name || !customer.email) {
      throw new Error(`Order ${order._id || '(unknown)'} did not include customer details.`);
    }

    console.log(`Order id: ${order._id}`);
    console.log(`User id: ${customer._id}`);
    console.log(`Ordered by: ${customer.name} ( ${customer.email} )`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
