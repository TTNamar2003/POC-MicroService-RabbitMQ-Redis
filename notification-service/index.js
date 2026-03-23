const express = require('express');
const cors = require('cors');
const queue = require('./queue');

const app = express();
app.use(cors());
const PORT = process.env.PORT || 3004;

async function start() {
  await queue.connectRabbitMQ();

  const handleNotification = (eventName, payload) => {
    console.log(`[Notification Service] ⏳ Preparing email for Order ID: ${payload.orderId} (Waiting 10s...)`);
    setTimeout(() => {
      console.log(`\n================================`);
      console.log(`📧 MOCK EMAIL NOTIFICATION SENT`);
      console.log(`Event: ${eventName}`);
      console.log(`To: user@example.com`);
      console.log(`Order ID: ${payload.orderId}`);
      if (eventName === 'PAYMENT_SUCCESS') {
        console.log(`Message: Your order for ${payload.quantity}x ${payload.productId} has been confirmed. TXN: ${payload.transactionId}`);
      } else {
        console.log(`Message: We could not process your order due to: ${payload.reason}`);
      }
      console.log(`================================\n`);
    }, 10000); // 10s delay
  };

  queue.consumeEvent('PAYMENT_SUCCESS', (routingKey, payload) => handleNotification(routingKey, payload));
  queue.consumeEvent('PAYMENT_FAILED', (routingKey, payload) => handleNotification(routingKey, payload));
  queue.consumeEvent('STOCK_FAILED', (routingKey, payload) => handleNotification(routingKey, payload));

  app.get('/health', (req, res) => res.send('Notification Service OK'));

  app.listen(PORT, () => console.log(`Notification Service running on port ${PORT}`));
}

start();
