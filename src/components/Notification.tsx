'use client';

import React from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface NotificationProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export default function Notification({ toasts, onDismiss }: NotificationProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-container">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.type}`}>
          {toast.type === 'success' && <CheckCircle2 size={20} style={{ color: '#10b981' }} />}
          {toast.type === 'error' && <AlertTriangle size={20} style={{ color: '#f43f5e' }} />}
          {toast.type === 'info' && <Info size={20} style={{ color: '#3b82f6' }} />}
          
          <span style={{ flex: 1, fontSize: '0.875rem' }}>{toast.message}</span>
          
          <button
            onClick={() => onDismiss(toast.id)}
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
