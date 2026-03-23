const express = require('express');
const cors = require('cors');
const queue = require('./queue');

const app = express();
app.use(cors());
const PORT = process.env.PORT || 3003;

async function start() {
  await queue.connectRabbitMQ();

  queue.consumeEvent('STOCK_CONFIRMED', (payload) => {
    const { orderId, productId, quantity } = payload;

    console.log(`[Payment Service] ⏳ Processing payment for Order ID: ${orderId} (Waiting 10s...)`);

    // Simulate payment processing
    setTimeout(() => {
      // 80% success rate
      const isSuccess = Math.random() < 0.8;

      if (isSuccess) {
        console.log(`[Payment Service] ✅ Payment SUCCESS for Order ID: ${orderId}`);
        queue.publishEvent('PAYMENT_SUCCESS', { orderId, productId, quantity, transactionId: `TXN-${Date.now()}` });
      } else {
        console.log(`[Payment Service] ❌ Payment FAILED for Order ID: ${orderId}`);
        queue.publishEvent('PAYMENT_FAILED', { orderId, productId, quantity, reason: 'Insufficient funds or gateway error' });
      }
    }, 10000); // 10s delay
  });

  app.get('/health', (req, res) => res.send('Payment Service OK'));

  app.listen(PORT, () => console.log(`Payment Service running on port ${PORT}`));
}

start();
