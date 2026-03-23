const amqp = require('amqplib');

let channel = null;
const EXCHANGE_NAME = 'ORDER_EVENTS';
const CONSUME_DELAYS_MS = {
  PAYMENT_SUCCESS: 40000
};

async function connectRabbitMQ() {
  try {
    const connection = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://localhost:5672');
    channel = await connection.createChannel();
    console.log('Connected to RabbitMQ for Notification Service');
    await channel.assertExchange(EXCHANGE_NAME, 'direct', { durable: true });
  } catch (err) {
    console.error('RabbitMQ Error:', err);
  }
}

async function consumeEvent(routingKey, callback) {
  if (!channel) return;
  
  const queueName = `notification_svc_${routingKey}_queue`;
  const q = await channel.assertQueue(queueName, { durable: true });
  await channel.bindQueue(q.queue, EXCHANGE_NAME, routingKey);

  const consumerTag = `notification_svc_${routingKey}_consumer`;
  channel.consume(q.queue, (msg) => {
    if (msg) {
      const payload = JSON.parse(msg.content.toString());
      console.log(`[Notification Service] 📥 Consumed message from queue '${queueName}' (Routing Key: ${routingKey}) \nPayload:`, payload);
      const delayMs = CONSUME_DELAYS_MS[routingKey] || 0;
      const processMessage = () => {
        Promise.resolve(callback(routingKey, payload))
          .catch((err) => {
            console.error(`[Notification Service] Consumer callback error for '${routingKey}':`, err);
          })
          .finally(() => {
            channel.ack(msg);
          });
      };

      if (delayMs > 0) {
        console.log(`[Notification Service] ⏳ Delaying consume for ${delayMs / 1000}s before processing '${routingKey}'`);
        setTimeout(processMessage, delayMs);
      } else {
        processMessage();
      }
    }
  }, { consumerTag });
}

module.exports = { connectRabbitMQ, consumeEvent };
