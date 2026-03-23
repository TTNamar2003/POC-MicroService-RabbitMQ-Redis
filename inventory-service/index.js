const express = require('express');
const cors = require('cors');
const queue = require('./queue');

const redisClient = require('./redis');

const app = express();
app.use(cors());
const PORT = process.env.PORT || 3002;

// Simplified Stock map
const MOCK_STOCK = {
  'PROD1': 100,
  'PROD2': 0 // Out of stock
};

const PRODUCT_NAMES = {
  'PROD1': 'Wireless Mouse',
  'PROD2': 'Mechanical Keyboard'
};

const processedOrders = new Set();
const cancelledOrders = new Set();

async function syncInventoryToCache() {
  let names = await redisClient.getProductNames();
  if (!names) {
    names = PRODUCT_NAMES;
    await redisClient.setProductNames(names);
  }

  const inventoryList = Object.keys(MOCK_STOCK).map(id => ({
    id,
    name: names[id] || id,
    quantity: MOCK_STOCK[id]
  }));

  await redisClient.setFullInventory(inventoryList);
  return inventoryList;
}

async function start() {
  await redisClient.connectRedis();
  await queue.connectRabbitMQ();

  // Initialize cache on startup
  await syncInventoryToCache();

  queue.consumeEvent('ORDER_CREATED', (payload) => {
    const { orderId, productId, quantity } = payload;

    console.log(`[Inventory Service] ⏳ Checking stock for Order ID: ${orderId} (Waiting 10s...)`);
    // Simulate processing delay of 10 seconds
    setTimeout(() => {
      if (cancelledOrders.has(orderId)) {
        console.log(`[Inventory Service] 🚫 Order ${orderId} was cancelled before stock confirmation. Skipping deduction.`);
        return;
      }

      const available = MOCK_STOCK[productId] ?? 100; // Default to 100 if unknown

      if (available >= quantity) {
        processedOrders.add(orderId);
        MOCK_STOCK[productId] -= quantity;
        console.log(`[Inventory Service] ✅ Stock CONFIRMED for Order ID: ${orderId}. Remaining ${productId}: ${MOCK_STOCK[productId]}`);

        // Synchronous cache update
        syncInventoryToCache().catch(err => console.error('Cache sync error:', err));

        queue.publishEvent('STOCK_CONFIRMED', { orderId, productId, quantity });
      } else {
        console.log(`[Inventory Service] ❌ Stock FAILED for Order ID: ${orderId}`);
        queue.publishEvent('STOCK_FAILED', { orderId, productId, reason: 'Out of stock' });
      }
    }, 10000); // 10s delay
  });

  queue.consumeEvent('ORDER_CANCELLED', (payload) => {
    const { orderId, productId, quantity } = payload;
    cancelledOrders.add(orderId);

    if (processedOrders.has(orderId)) {
      MOCK_STOCK[productId] = (MOCK_STOCK[productId] || 0) + quantity;
      console.log(`[Inventory Service] 🔄 RESTORED Stock for cancelled Order ID: ${orderId}. Current ${productId}: ${MOCK_STOCK[productId]}`);

      // Synchronous cache update
      syncInventoryToCache().catch(err => console.error('Cache sync error:', err));
    }
  });

  queue.consumeEvent('PAYMENT_FAILED', (payload) => {
    const { orderId, productId, quantity } = payload;
    if (productId && quantity) {
      MOCK_STOCK[productId] = (MOCK_STOCK[productId] || 0) + quantity;
      console.log(`[Inventory Service] 🔄 RESTORED Stock for Order ID: ${orderId} (Payment Failed). Current ${productId}: ${MOCK_STOCK[productId]}`);

      // Synchronous cache update
      syncInventoryToCache().catch(err => console.error('Cache sync error:', err));
    }
  });

  app.get('/api/inventory', async (req, res) => {
    let inventoryList = await redisClient.getFullInventory();
    if (!inventoryList) {
      console.log('[Inventory Service] GET /api/inventory source=fallback(stock-map -> cache)');
      inventoryList = await syncInventoryToCache();
    } else {
      console.log('[Inventory Service] GET /api/inventory source=cache(redis)');
    }

    res.json({ inventory: inventoryList });
  });

  app.get('/health', (req, res) => res.send('Inventory Service OK'));

  app.listen(PORT, () => console.log(`Inventory Service running on port ${PORT}`));
}

start();
