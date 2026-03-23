const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, 'db.json');

function readDb() {
  if (!fs.existsSync(DB_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
  } catch(e) { return {}; }
}

function writeDb(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

module.exports = {
  createOrder: (order) => {
    const db = readDb();
    db[order.orderId] = order;
    writeDb(db);
    return order;
  },
  getAllOrders: () => {
    const db = readDb();
    return Object.values(db)
      .filter((entry) => entry && entry.orderId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },
  getOrder: (orderId) => {
    const db = readDb();
    return db[orderId];
  },
  updateOrderStatus: (orderId, status) => {
    const db = readDb();
    if (db[orderId]) {
      db[orderId].status = status;
      db[orderId].updatedAt = new Date().toISOString();
      if (!db[orderId].history) {
        db[orderId].history = [];
      }
      db[orderId].history.push({ status, timestamp: new Date().toISOString() });
      writeDb(db);
      return db[orderId];
    }
    return null;
  }
};
