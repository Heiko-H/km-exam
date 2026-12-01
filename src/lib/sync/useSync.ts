import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExamEvent } from '../types';
import { enqueue, flushQueue, loadQueue, mergePulledEvents, saveQueue, type OpExecutor, type PendingOp } from './syncQueue';

export interface SyncState {
  online: boolean;
  pending: number;
  syncing: boolean;
  failed: boolean;
}

interface UseSyncOptions {
  userId: string | null;
  execute: OpExecutor;
  pull: () => Promise<ExamEvent[]>;
  onPulled: (merge: (local: ExamEvent[]) => ExamEvent[]) => void;
}

export function useSync({ userId, execute, pull, onPulled }: UseSyncOptions) {
  const queueRef = useRef<PendingOp[]>([]);
  const runningRef = useRef(false);
  const againRef = useRef(false);
  const [state, setState] = useState<SyncState>({ online: navigator.onLine, pending: 0, syncing: false, failed: false });

  const sync = useCallback(async () => {
    if (!userId) return;
    if (runningRef.current) {
      againRef.current = true;
      return;
    }
    runningRef.current = true;
    setState((current) => ({ ...current, syncing: true }));
    try {
      do {
        againRef.current = false;
        const snapshot = queueRef.current;
        const { remaining, error } = await flushQueue(snapshot, execute);
        // Remove only the uploaded operations; ops added meanwhile stay in the queue.
        const uploaded = new Set(snapshot.slice(0, snapshot.length - remaining.length));
        queueRef.current = queueRef.current.filter((op) => !uploaded.has(op));
        saveQueue(userId, queueRef.current);
        if (error) {
          setState((current) => ({ ...current, failed: true, pending: queueRef.current.length }));
          return;
        }
        const server = await pull();
        const pendingNow = queueRef.current;
        onPulled((local) => mergePulledEvents(local, server, pendingNow));
        setState((current) => ({ ...current, failed: false, online: true }));
      } while (againRef.current);
    } catch {
      setState((current) => ({ ...current, failed: true }));
    } finally {
      runningRef.current = false;
      setState((current) => ({ ...current, syncing: false, pending: queueRef.current.length }));
    }
  }, [execute, onPulled, pull, userId]);

  const push = useCallback((ops: PendingOp[]) => {
    if (!userId || ops.length === 0) return;
    queueRef.current = enqueue(queueRef.current, ops);
    saveQueue(userId, queueRef.current);
    setState((current) => ({ ...current, pending: queueRef.current.length }));
    void sync();
  }, [sync, userId]);

  useEffect(() => {
    if (!userId) {
      queueRef.current = [];
      setState((current) => ({ ...current, pending: 0, failed: false }));
      return;
    }
    queueRef.current = loadQueue(userId);
    setState((current) => ({ ...current, pending: queueRef.current.length }));
    void sync();
    const goOnline = () => { setState((current) => ({ ...current, online: true })); void sync(); };
    const goOffline = () => setState((current) => ({ ...current, online: false }));
    const onFocus = () => { void sync(); };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('focus', onFocus);
    };
  }, [sync, userId]);

  return { state, push, sync };
}
