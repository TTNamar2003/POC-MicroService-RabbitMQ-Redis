const amqp = require('amqplib');

let channel = null;
const EXCHANGE_NAME = 'ORDER_EVENTS';
const CONSUME_DELAYS_MS = {
  ORDER_CREATED: 40000
};

async function connectRabbitMQ() {
  try {
    const connection = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://localhost:5672');
    channel = await connection.createChannel();
    console.log('Connected to RabbitMQ for Inventory Service');
    await channel.assertExchange(EXCHANGE_NAME, 'direct', { durable: true });
  } catch (err) {
    console.error('RabbitMQ Error:', err);
  }
}

function publishEvent(routingKey, payload) {
  if (!channel) return;
  channel.publish(EXCHANGE_NAME, routingKey, Buffer.from(JSON.stringify(payload)), { persistent: true });
  console.log(`[Inventory Service] 📤 Produced message to exchange '${EXCHANGE_NAME}' (Routing Key: ${routingKey}) \nPayload:`, payload);
}

async function consumeEvent(routingKey, callback) {
  if (!channel) return;
  
  const queueName = `inventory_svc_${routingKey}_queue`;
  const q = await channel.assertQueue(queueName, { durable: true });
  await channel.bindQueue(q.queue, EXCHANGE_NAME, routingKey);

  const consumerTag = `inventory_svc_${routingKey}_consumer`;
  channel.consume(q.queue, (msg) => {
    if (msg) {
      const payload = JSON.parse(msg.content.toString());
      console.log(`[Inventory Service] 📥 Consumed message from queue '${queueName}' (Routing Key: ${routingKey}) \nPayload:`, payload);
      const delayMs = CONSUME_DELAYS_MS[routingKey] || 0;
      const processMessage = () => {
        Promise.resolve(callback(payload))
          .catch((err) => {
            console.error(`[Inventory Service] Consumer callback error for '${routingKey}':`, err);
          })
          .finally(() => {
            channel.ack(msg);
          });
      };

      if (delayMs > 0) {
        console.log(`[Inventory Service] ⏳ Delaying consume for ${delayMs / 1000}s before processing '${routingKey}'`);
        setTimeout(processMessage, delayMs);
      } else {
        processMessage();
      }
    }
  }, { consumerTag });
}

module.exports = { connectRabbitMQ, publishEvent, consumeEvent };
