'use client';

import React, { useState, useEffect } from 'react';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { getPendingRecords, updateRecordSyncStatus } from '@/db/indexedDB';
import { SyncResult } from '@/types';

interface SyncBadgeProps {
  isOnline: boolean;
  onSyncComplete?: () => void;
}

export default function SyncBadge({ isOnline, onSyncComplete }: SyncBadgeProps) {
  const [mounted, setMounted] = useState<boolean>(false);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const checkPending = async () => {
    try {
      const pending = await getPendingRecords();
      setPendingCount(pending.length);
    } catch (e) {
      console.error('Could not read the entries waiting to be sent:', e);
    }
  };

  useEffect(() => {
    setMounted(true);
    checkPending();
    const interval = setInterval(checkPending, 5000);
    return () => clearInterval(interval);
  }, []);

  // Trigger automatic sync when coming online
  useEffect(() => {
    if (mounted && isOnline && pendingCount > 0 && !isSyncing) {
      triggerSync();
    }
  }, [isOnline, mounted]);

  const triggerSync = async () => {
    if (!isOnline) {
      setSyncMessage('No internet yet. Entries stay saved on this device.');
      setTimeout(() => setSyncMessage(null), 3000);
      return;
    }

    try {
      setIsSyncing(true);
      setSyncMessage('Sending saved entries to the central office...');
      const pendingRecords = await getPendingRecords();

      if (pendingRecords.length === 0) {
        setIsSyncing(false);
        setSyncMessage('Everything has already been sent.');
        setTimeout(() => setSyncMessage(null), 3000);
        return;
      }

      const response = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingRecords)
      });

      const result: SyncResult = await response.json();

      if (result.success) {
        // Mark the on-device copies that made it to the central office
        for (const record of pendingRecords) {
          if (result.errors && result.errors.some((e) => e.record_id === record.record_id)) {
            const err = result.errors.find((e) => e.record_id === record.record_id);
            await updateRecordSyncStatus(record.record_id, 'error', err?.error);
          } else {
            await updateRecordSyncStatus(record.record_id, 'synced');
          }
        }

        setSyncMessage(`${result.synced_count} entries were sent.`);
        checkPending();
        if (onSyncComplete) onSyncComplete();
      } else {
        setSyncMessage(`Could not send the entries: ${result.message}`);
      }
    } catch (error: any) {
      console.error('Could not send the saved entries:', error);
      setSyncMessage('Could not reach the central office. Please try again.');
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncMessage(null), 4000);
    }
  };

  if (!mounted) {
    return (
      <span className="badge-online" suppressHydrationWarning>
        <span className="status-dot"></span>
        <Wifi size={14} />
        <span>Online</span>
      </span>
    );
  }

  return (
    <div className="sync-badge-wrap" suppressHydrationWarning>
      {/* Connectivity Pill */}
      {isOnline ? (
        <span className="badge-online">
          <span className="status-dot"></span>
          <Wifi size={14} />
          <span className="hide-xs">Online</span>
        </span>
      ) : (
        <span className="badge-offline">
          <span className="status-dot" style={{ backgroundColor: '#d97706', boxShadow: '0 0 6px #d97706' }}></span>
          <WifiOff size={14} />
          <span className="hide-xs">Offline</span>
        </span>
      )}

      {pendingCount > 0 && (
        <button
          onClick={triggerSync}
          disabled={isSyncing || !isOnline}
          className="btn btn-secondary btn-sm sync-pending-btn"
          style={{
            borderColor: 'rgba(217, 119, 6, 0.4)',
            color: 'var(--accent-amber)'
          }}
          title={isOnline ? 'Send the entries saved on this device' : 'Connect to the internet to send entries'}
        >
          <RefreshCw size={12} className={isSyncing ? 'animate-spin' : ''} style={{ animation: isSyncing ? 'spin 1s linear infinite' : 'none' }} />
          <span>{isSyncing ? 'Sending...' : `Send (${pendingCount})`}</span>
        </button>
      )}

      {syncMessage && (
        <span className="sync-message hide-sm">
          {syncMessage}
        </span>
      )}
    </div>
  );
}
