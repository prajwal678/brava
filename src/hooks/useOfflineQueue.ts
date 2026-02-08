import { useEffect, useRef } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { replayQueue } from '../services/offlineQueue';

// auto-replays the offline queue when network comes back
export function useOfflineQueue() {
    const wasOffline = useRef(false);

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener((state) => {
            const online = state.isConnected && state.isInternetReachable !== false;
            if (online && wasOffline.current) {
                replayQueue().then(({ succeeded, failed }) => {
                    if (succeeded > 0 || failed > 0) {
                        console.log(`offline queue: ${succeeded} synced, ${failed} failed`);
                    }
                });
            }
            wasOffline.current = !online;
        });

        return () => unsubscribe();
    }, []);
}
