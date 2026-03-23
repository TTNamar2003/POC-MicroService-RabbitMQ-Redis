"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function Home() {
  const [productId, setProductId] = useState('PROD1');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(false);

  const [inventory, setInventory] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);

  const router = useRouter();

  const fetchDashboardData = async () => {
    try {
      const [invRes, ordRes] = await Promise.all([
        fetch('http://localhost:3002/api/inventory'),
        fetch('http://localhost:3001/api/orders')
      ]);
      if (invRes.ok) {
        const invData = await invRes.json();
        setInventory(invData.inventory || []);
      }
      if (ordRes.ok) {
        const ordData = await ordRes.json();
        setOrders(ordData.orders || []);
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    // Refresh periodically so user can see live inventory updates
    const interval = setInterval(fetchDashboardData, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('http://localhost:3001/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, quantity })
      });
      const data = await res.json();
      if (res.ok) {
        router.push(`/status?id=${data.orderId}`);
      } else {
        alert('Error: ' + data.error);
      }
    } catch (err) {
      alert('Network error. Ensure Order Service is running on port 3001.');
    } finally {
      setLoading(false);
      fetchDashboardData();
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center py-10 bg-gray-50 text-black px-4">
      {/* Create Order Section */}
      <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-2xl border border-gray-100 mb-8">
        <h1 className="text-2xl flex items-center font-bold mb-6 text-gray-800 border-b pb-4">
          <span className="bg-blue-600 text-white px-3 py-1 rounded-md text-sm mr-3 shadow">POC</span>
          Create New Order
        </h1>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Product</label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                {inventory.length > 0 ? (
                  inventory.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name} (Available: {item.quantity})
                    </option>
                  ))
                ) : (
                  <option value="PROD1">Loading Inventory...</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Quantity</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg shadow-md transition-all mt-4 disabled:opacity-50"
          >
            {loading ? 'Processing...' : 'Place Order Now'}
          </button>
        </form>
      </div>

      {/* Order History Section */}
      <div id="history" className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-4xl border border-gray-100 scroll-mt-10">
        <h2 className="text-xl font-bold mb-4 text-gray-800 border-b pb-4">Order History Dashboard</h2>
        <div className="overflow-x-auto">
          {orders.length === 0 ? (
            <p className="text-gray-500 italic text-center py-4">No orders placed yet.</p>
          ) : (
            <table className="min-w-full text-left bg-white">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="py-3 px-4 text-sm font-semibold text-gray-600">Order ID</th>
                  <th className="py-3 px-4 text-sm font-semibold text-gray-600">Product</th>
                  <th className="py-3 px-4 text-sm font-semibold text-gray-600">Qty</th>
                  <th className="py-3 px-4 text-sm font-semibold text-gray-600">Status</th>
                  <th className="py-3 px-4 text-sm font-semibold text-gray-600">Date/Time</th>
                  <th className="py-3 px-4 text-sm font-semibold text-gray-600">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map(order => (
                  <tr key={order.orderId} className="hover:bg-blue-50 transition-colors">
                    <td className="py-3 px-4 text-xs font-mono text-gray-500">{order.orderId.substring(0, 8)}...</td>
                    <td className="py-3 px-4 font-medium text-gray-800">{order.productId}</td>
                    <td className="py-3 px-4 text-gray-600">{order.quantity}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-1 text-xs rounded-full font-bold ${order.status === 'COMPLETED' ? 'bg-green-100 text-green-700' : order.status.includes('FAILED') ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-sm text-gray-500 whitespace-nowrap">{new Date(order.createdAt).toLocaleTimeString()}</td>
                    <td className="py-3 px-4">
                      <Link href={`/status?id=${order.orderId}`} className="text-blue-600 hover:text-blue-800 text-sm font-semibold hover:underline">
                        View Tracker &rarr;
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </main>
  );
}
