"use client";

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import React, { Suspense } from 'react';
import { useRouter } from 'next/navigation';

function StatusContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('id');
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);
  const router = useRouter(); // requires next/navigation import (which is present)

  useEffect(() => {
    if (!orderId) return;
    
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`http://localhost:3001/api/orders/${orderId}`);
        const data = await res.json();
        if (res.ok) setOrder(data.order);
        else setError(data.error);
      } catch (err) {
        setError('Error connecting to Order Service');
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [orderId]);

  if (!orderId) {
    return <p className="text-gray-600">No Order ID provided.</p>;
  }

  const getStatusColor = (status: string) => {
    if (status.includes('CANCELLED')) return 'bg-gray-100 text-gray-800 border-gray-200';
    switch (status) {
      case 'PENDING': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'STOCK_CONFIRMED': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'COMPLETED': return 'bg-green-100 text-green-800 border-green-200';
      default: return 'bg-red-100 text-red-800 border-red-200';
    }
  };

  const isCancelDisabled = () => {
    if (!order) return true;
    if (order.status.includes('CANCELLED')) return true;
    if (order.status === 'COMPLETED') {
      const completionEvent = order.history?.find((h: any) => h.status === 'COMPLETED');
      const updatedAt = completionEvent ? new Date(completionEvent.timestamp) : new Date(order.updatedAt);
      if (Date.now() - updatedAt.getTime() > 2 * 60 * 1000) return true;
    }
    return false;
  };

  const handleCancel = async () => {
    if (!confirm('Are you sure you want to cancel this order?')) return;
    setCancelLoading(true);
    try {
      const res = await fetch(`http://localhost:3001/api/orders/${orderId}/cancel`, {
        method: 'POST'
      });
      const data = await res.json();
      if (!res.ok) alert('Error cancelling order: ' + data.error);
    } catch (err) {
      alert('Network error while cancelling order.');
    } finally {
      setCancelLoading(false);
    }
  };

  return (
    <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-lg border-t-4 border-blue-600">
      <h1 className="text-3xl font-extrabold mb-2 text-gray-800">Order Tracker</h1>
      <p className="text-gray-500 text-sm mb-6 break-all bg-gray-50 px-3 py-2 rounded border">ID: {orderId}</p>

      {error ? (
        <div className="p-4 bg-red-50 text-red-700 rounded-md mb-4 border border-red-100">{error}</div>
      ) : !order ? (
        <div className="animate-pulse space-y-4 py-4">
          <div className="h-6 bg-gray-200 rounded w-1/2"></div>
          <div className="h-6 bg-gray-200 rounded w-3/4"></div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl border border-gray-100 shadow-inner">
            <span className="font-medium text-gray-600">Product Line item</span>
            <span className="font-bold text-gray-800">{order.productId} (x{order.quantity})</span>
          </div>
          
          <div className="mt-8">
            <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 text-center">Live Fulfillment Status</h2>
            <div className={`px-4 py-4 rounded-xl font-bold text-center text-lg ${getStatusColor(order.status)} transition-colors duration-500 shadow-sm border`}>
              {order.status.replace(/_/g, ' ')}
            </div>
            <p className="text-xs text-center text-gray-400 mt-3 font-mono">
              Last Updated At: {new Date(order.updatedAt).toLocaleTimeString()}
            </p>
          </div>

          {/* History Timeline */}
          {order.history && order.history.length > 0 && (
            <div className="mt-10">
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-6 text-center border-t border-gray-100 pt-6">Order Timeline</h3>
              <div className="relative border-l-2 border-slate-200 ml-4 md:ml-8 space-y-6">
                {order.history.map((event: any, index: number) => (
                  <div key={index} className="relative pl-6">
                    {/* Timeline Dot */}
                    <span 
                      className={`absolute -left-[9px] top-1 h-4 w-4 rounded-full border-2 border-white shadow-sm ${
                        index === order.history.length - 1 ? 'bg-blue-500 ring-4 ring-blue-100' : 'bg-slate-300'
                      }`}
                    ></span>
                    
                    {/* Event Details */}
                    <div className="flex flex-col">
                      <h4 className={`text-sm font-bold tracking-wide ${
                        index === order.history.length - 1 ? 'text-blue-700' : 'text-slate-600'
                      }`}>
                        {event.status.replace(/_/g, ' ')}
                      </h4>
                      <span className="text-xs text-slate-400 font-mono mt-0.5">
                        {new Date(event.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-8 pt-4 border-t border-gray-100 flex justify-center">
             <button
                onClick={handleCancel}
                disabled={isCancelDisabled() || cancelLoading}
                className="w-full sm:w-auto px-6 py-2 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 border border-red-200 rounded-lg font-semibold transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed"
             >
                {cancelLoading ? 'Cancelling...' : 'Cancel Order'}
             </button>
          </div>
        </div>
      )}

      <div className="mt-8 pt-5 text-center flex flex-col sm:flex-row justify-center items-center gap-4 sm:space-x-8 border-t border-gray-100">
        <Link href="/" className="text-blue-600 hover:text-blue-800 font-medium hover:underline text-sm transition-all pb-1 border-b border-transparent hover:border-blue-800">
          &larr; Place Another Order
        </Link>
        <Link href="/#history" className="text-blue-600 hover:text-blue-800 font-medium hover:underline text-sm transition-all pb-1 border-b border-transparent hover:border-blue-800">
          View Order History &rarr;
        </Link>
      </div>
    </div>
  );
}

export default function StatusPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 text-black p-6">
        <Suspense fallback={<div className="text-gray-500 text-xl font-medium animate-pulse">Loading tracker...</div>}>
            <StatusContent />
        </Suspense>
    </main>
  );
}
