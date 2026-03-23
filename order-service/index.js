const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const db = require('./database');
const redisClient = require('./redis');
const queue = require('./queue');

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 3001;

app.post('/api/orders', async (req, res) => {
  const { productId, quantity } = req.body;
  if (!productId || !quantity) return res.status(400).json({ error: 'Missing productId or quantity' });

  const orderId = uuidv4();
  const order = {
    orderId,
    productId,
    quantity,
    status: 'PENDING',
    history: [{ status: 'PENDING', timestamp: new Date().toISOString() }],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  // 1. Save in local mock DB
  db.createOrder(order);

  // 2. Cache status in Redis
  await redisClient.setOrderStatus(orderId, order);
  
  // 3. Update the ALL_ORDERS cache (write-through)
  const allOrders = db.getAllOrders();
  await redisClient.setAllOrders(allOrders);

  // 4. Publish to RabbitMQ
  queue.publishEvent('ORDER_CREATED', { orderId, productId, quantity });

  res.status(201).json({ message: 'Order created successfully', orderId, status: 'PENDING' });
});

app.get('/api/orders', async (req, res) => {
  // 1. Check Redis first
  const cachedOrders = await redisClient.getAllOrders();
  if (cachedOrders && cachedOrders.length > 0) {
    console.log('[Order Service] GET /api/orders source=cache(redis)');
    return res.json({ source: 'redis', orders: cachedOrders });
  }

  // 2. Fallback to DB
  const allOrders = db.getAllOrders();
  // Populate the cache if missing (lazy loading just in case write-through missed somehow)
  if (allOrders && allOrders.length > 0) {
    await redisClient.setAllOrders(allOrders);
  }

  console.log('[Order Service] GET /api/orders source=database(db.json)');
  res.json({ source: 'database', orders: allOrders });
});

app.get('/api/orders/:id', async (req, res) => {
  const { id } = req.params;

  // 1. Check Redis `all_orders` first as per requirements
  const cachedAllOrders = await redisClient.getAllOrders();
  if (cachedAllOrders && cachedAllOrders.length > 0) {
    const foundOrder = cachedAllOrders.find(o => o.orderId === id);
    if (foundOrder) {
      console.log(`[Order Service] GET /api/orders/${id} source=cache(redis:all_orders)`);
      return res.json({ source: 'redis (all_orders)', order: foundOrder });
    }
  }

  // Fallback: check db
  const dbOrder = db.getOrder(id);
  if (dbOrder) {
    console.log(`[Order Service] GET /api/orders/${id} source=database(db.json)`);
    return res.json({ source: 'database', order: dbOrder });
  }

  res.status(404).json({ error: 'Order not found' });
});

app.post('/api/orders/:id/cancel', async (req, res) => {
  const { id } = req.params;
  const order = db.getOrder(id);

  if (!order) return res.status(404).json({ error: 'Order not found' });
  
  if (order.status.includes('CANCELLED')) {
    return res.status(400).json({ error: 'Order is already cancelled' });
  }

  if (order.status === 'COMPLETED') {
    // Check if 2 minutes have passed
    const completionEvent = order.history.find(h => h.status === 'COMPLETED');
    const updatedAt = completionEvent ? new Date(completionEvent.timestamp) : new Date(order.updatedAt);
    
    if (Date.now() - updatedAt.getTime() > 2 * 60 * 1000) {
      return res.status(400).json({ error: 'Cannot cancel order after 2 minutes of completion' });
    }
  }

  // Update Status
  const updatedOrder = db.updateOrderStatus(id, 'CANCELLED_BY_USER');
  if (updatedOrder) {
    // Write-through caching for individual order
    await redisClient.setOrderStatus(id, updatedOrder);
    
    // Write-through caching for ALL_ORDERS list
    const allOrders = db.getAllOrders();
    await redisClient.setAllOrders(allOrders);
    
    // Publish cancelled event to RabbitMQ
    queue.publishEvent('ORDER_CANCELLED', { 
      orderId: id, 
      productId: updatedOrder.productId, 
      quantity: updatedOrder.quantity 
    });

    return res.json({ message: 'Order cancelled successfully', order: updatedOrder });
  }

  res.status(500).json({ error: 'Failed to cancel order' });
});

async function start() {
  await redisClient.connectRedis();
  await queue.connectRabbitMQ();

  // Listen for terminal events to update order status
  const updateStatus = async (payload, status) => {
    const { orderId } = payload;
    const updated = db.updateOrderStatus(orderId, status);
    if (updated) {
      // Write-through caching for individual order
      await redisClient.setOrderStatus(orderId, updated);
      
      // Write-through caching for ALL_ORDERS list
      const allOrders = db.getAllOrders();
      await redisClient.setAllOrders(allOrders);
      
      console.log(`[Order App] Updated order ${orderId} to ${status}`);
    }
  };

  queue.consumeEvent('PAYMENT_SUCCESS', (payload) => updateStatus(payload, 'COMPLETED'));
  queue.consumeEvent('PAYMENT_FAILED', (payload) => updateStatus(payload, 'CANCELLED_PAYMENT_FAILED'));
  queue.consumeEvent('STOCK_FAILED', (payload) => updateStatus(payload, 'CANCELLED_OUT_OF_STOCK'));
  queue.consumeEvent('STOCK_CONFIRMED', (payload) => updateStatus(payload, 'STOCK_CONFIRMED'));

  app.listen(PORT, () => {
    console.log(`Order Service running on port ${PORT}`);
  });
}

start();
