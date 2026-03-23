# Order Processing Microservices POC

## 📚 Overview
This is a comprehensive Proof of Concept (POC) demonstrating an **Event-Driven Microservices Architecture** using Node.js, Express, RabbitMQ, Redis, and a Next.js frontend application. The goal is to separate concerns across multiple autonomous services interacting asynchronously via message queues.


---

## 🏗️ Architecture & How It Works

The system is decoupled into an HTTP API gateway/orchestrator (Order Service) and three downstream services (Inventory, Payment, Notification) processing an active RabbitMQ queue pipeline.

### The Macro Flow
1. **Frontend (Next.js)**: Users create an order via a web form. The Next.js app sends an HTTP `POST` to the Order Service.
2. **Order Service (Port 3001)**: 
   - Receives the POST payload, generating a unique Order ID and allocating it centrally to an in-memory DB or active datastore (`PENDING` state).
   - Immediately caches the `PENDING` status in **Redis** for hyper-fast frontend polling reads.
   - Publishes an asymptomatic `ORDER_CREATED` event to **RabbitMQ** to inform the rest of the chain.
3. **Inventory Service (Port 3002)**: 
   - Consumes the `ORDER_CREATED` event from the queue.
   - Checks static stock availability.
   - If stock exists: Publishes `STOCK_CONFIRMED`.
   - If out of stock: Publishes `STOCK_FAILED`.
4. **Payment Service (Port 3003)**: 
   - Consumes the `STOCK_CONFIRMED` event.
   - Connects to a mock Payment Gateway simulation (math.random to simulate an 80% success payload).
   - Publishes either `PAYMENT_SUCCESS` or `PAYMENT_FAILED`.
5. **Notification Service (Port 3004)**: 
   - Listens to terminal events affecting the user directly (`PAYMENT_SUCCESS`, `PAYMENT_FAILED`, `STOCK_FAILED`).
   - Simulates sending a confirmation/failure email to the user.
6. **Order Service Feedback Loop**:
    - The Order Service constantly listens to the queue for status updates (e.g., `STOCK_CONFIRMED`, `PAYMENT_SUCCESS`) and synchronizes these asynchronously back into the backend **Redis Cache** array. Any frontend polling `GET /api/orders/:id` sees this instantly.

---

## 📦 System Dependencies & Installation

### Prerequisites
- Node.js (v18+)
- Docker Desktop (Required to host Redis and RabbitMQ)
- npm (Node Package Manager)

### Step 1: Initialize Project Root Dependencies
1. Open PowerShell or Terminal.
2. Navigate to your project folder:
    ```powershell
    cd "c:/Users/Amar Singh/Desktop/TTN/Growth - Oct 2025 - Mar 2025/Project POC/order-processing-system"
    ```

### Step 2: Install Node Modules across the Microservices Architecture
The services are self-contained, meaning each folder contains a proprietary `package.json`. You must install the respective dependencies for each folder initially:
```powershell
cd order-service
npm install

cd ../inventory-service
npm install

cd ../payment-service
npm install

cd ../notification-service
npm install

cd ../frontend
npm install
```

---

## 🚀 How to Run the Project

You must boot the system sequentially. First the infrastructure datastores (Redis & RabbitMQ), then the consumer/producer backend microservices, and finally the Next.js visual frontend.

### 1. Launch Infrastructure via Docker
Ensure Docker Desktop is open. Start Redis and RabbitMQ.
```powershell
cd "c:/Users/Amar Singh/Desktop/TTN/Growth - Oct 2025 - Mar 2025/Project POC/order-processing-system
docker-compose up -d
```
*(Wait a few seconds for RabbitMQ to boot. You can view the RabbitMQ Management UI at `http://localhost:15672` using `guest`/`guest` as credentials).*

### 2. Start the 4 Backend Microservices
Open **4 separate terminals** (or use VS Code Split Terminals):
- **Terminal 1 (Order Service):** 
  ```powershell
  cd order-service
  node index.js
  ```
- **Terminal 2 (Inventory Service):** 
  ```powershell
  cd inventory-service
  node index.js
  ```
- **Terminal 3 (Payment Service):** 
  ```powershell
  cd payment-service
  node index.js
  ```
- **Terminal 4 (Notification Service):** 
  ```powershell
  cd notification-service
  node index.js
  ```

### 3. Start the UI Frontend
Open a **5th terminal** for Next.js:
```powershell
cd frontend
npm run dev
```

---

## 🧪 Testing the POC 
1. Open your browser and go to `http://localhost:3000`.
2. Select **Product 1** and create an order.
3. Observe the frontend polling redirect! Watch the UI transition states: `PENDING` -> `STOCK_CONFIRMED` -> `COMPLETED`.
4. Review your **Terminal windows**—you'll see logging messages detailing how the `ORDER_CREATED` event hopped to Inventory via RabbitMQ, followed by Payment, and finalized by a Mock Email from Notification.
5. Trigger an error by placing an order for **Product 2** (Out of Stock) to visualize a `STOCK_FAILED` queue message dynamically updating the frontend into a cancelled order state.
