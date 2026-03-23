const { createClient } = require('redis');

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

redisClient.on('error', (err) => console.log('Redis Client Error', err));
redisClient.on('connect', () => console.log('Connected to Redis'));

async function connectRedis() {
  await redisClient.connect();
}

async function setProductNames(names) {
  // cache for 24 hours
  await redisClient.setEx('inventory:product_names', 86400, JSON.stringify(names));
}

async function getProductNames() {
  const data = await redisClient.get('inventory:product_names');
  return data ? JSON.parse(data) : null;
}

async function setFullInventory(inventoryList) {
  // cache indefinitely, we update it synchronously
  await redisClient.set('inventory:full_list', JSON.stringify(inventoryList));
}

async function getFullInventory() {
  const data = await redisClient.get('inventory:full_list');
  return data ? JSON.parse(data) : null;
}

module.exports = {
  connectRedis,
  setProductNames,
  getProductNames,
  setFullInventory,
  getFullInventory
};
