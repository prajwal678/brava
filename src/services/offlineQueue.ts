import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { QueuedOperation } from '../types';

const QUEUE_KEY = 'brava_offline_queue';

export async function getQueue(): Promise<QueuedOperation[]> {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
}

async function saveQueue(queue: QueuedOperation[]) {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export async function enqueue(op: Omit<QueuedOperation, 'id' | 'created_at'>) {
    const queue = await getQueue();
    queue.push({
        ...op,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        created_at: new Date().toISOString(),
    });
    await saveQueue(queue);
}

// replay all queued operations in order, removing successful ones
export async function replayQueue(): Promise<{ succeeded: number; failed: number }> {
    const queue = await getQueue();
    if (queue.length === 0) return { succeeded: 0, failed: 0 };

    const remaining: QueuedOperation[] = [];
    let succeeded = 0;
    let failed = 0;

    for (const op of queue) {
        try {
            if (op.operation === 'insert') {
                const { error } = await supabase.from(op.table).insert(op.payload);
                // gym session unique constraint violation is safe to ignore
                if (error) {
                    const isGymDuplicate =
                        op.table === 'gym_sessions' &&
                        (error.message.includes('unique') || error.message.includes('duplicate'));
                    if (isGymDuplicate) {
                        succeeded++;
                        continue;
                    }
                    remaining.push(op);
                    failed++;
                } else {
                    succeeded++;
                }
            } else if (op.operation === 'delete') {
                // payload must contain filter criteria: { id, table }
                const { error } = await supabase
                    .from(op.table)
                    .delete()
                    .match(op.payload as Record<string, string>);
                if (error) {
                    remaining.push(op);
                    failed++;
                } else {
                    succeeded++;
                }
            }
        } catch {
            remaining.push(op);
            failed++;
        }
    }

    await saveQueue(remaining);
    return { succeeded, failed };
}

export async function clearQueue() {
    await AsyncStorage.removeItem(QUEUE_KEY);
}
