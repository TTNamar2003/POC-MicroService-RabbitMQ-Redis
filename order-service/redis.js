const { createClient } = require('redis');

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

redisClient.on('error', (err) => console.log('Redis Client Error', err));
redisClient.on('connect', () => console.log('Connected to Redis'));

async function connectRedis() {
  await redisClient.connect();
}

async function setOrderStatus(orderId, statusData) {
  await redisClient.setEx(`order:${orderId}`, 3600, JSON.stringify(statusData)); // 1 hour TTL
}

async function getOrderStatus(orderId) {
  const data = await redisClient.get(`order:${orderId}`);
  return data ? JSON.parse(data) : null;
}

async function setAllOrders(ordersData) {
  await redisClient.setEx('all_orders', 3600, JSON.stringify(ordersData)); // 1 hr TTL
}

async function getAllOrders() {
  const data = await redisClient.get('all_orders');
  return data ? JSON.parse(data) : null;
}

module.exports = {
  connectRedis,
  setOrderStatus,
  getOrderStatus,
  setAllOrders,
  getAllOrders
};
