import React, { useCallback, useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { Calendar, DateData } from 'react-native-calendars';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from '../lib/supabase';
import { enqueue } from '../services/offlineQueue';
import { useAuth } from '../contexts/AuthContext';
import { useGroup } from '../contexts/GroupContext';

interface Props {
    onToggle: () => void;
}

export default function GymCalendar({ onToggle }: Props) {
    const { user } = useAuth();
    const { group } = useGroup();
    const [markedDates, setMarkedDates] = useState<Record<string, { selected: boolean; selectedColor: string }>>({});
    const [loading, setLoading] = useState(true);

    const fetchSessions = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        const { data } = await supabase
            .from('gym_sessions')
            .select('session_date')
            .eq('user_id', user.id);

        const marks: typeof markedDates = {};
        (data ?? []).forEach((s: { session_date: string }) => {
            marks[s.session_date] = { selected: true, selectedColor: '#10B981' };
        });
        setMarkedDates(marks);
        setLoading(false);
    }, [user?.id]);

    useEffect(() => { fetchSessions(); }, [fetchSessions]);

    const handleDayPress = async (day: DateData) => {
        if (!user || !group) return;
        const dateStr = day.dateString;
        const net = await NetInfo.fetch();
        const online = net.isConnected && net.isInternetReachable !== false;

        if (markedDates[dateStr]) {
            // optimistic UI: remove mark immediately
            setMarkedDates((prev) => {
                const next = { ...prev };
                delete next[dateStr];
                return next;
            });

            if (online) {
                await supabase
                    .from('gym_sessions')
                    .delete()
                    .eq('user_id', user.id)
                    .eq('session_date', dateStr);
            } else {
                await enqueue({
                    table: 'gym_sessions',
                    operation: 'delete',
                    payload: { user_id: user.id, session_date: dateStr },
                });
            }
        } else {
            // optimistic UI: add mark immediately
            setMarkedDates((prev) => ({
                ...prev,
                [dateStr]: { selected: true, selectedColor: '#10B981' },
            }));

            const payload = {
                user_id: user.id,
                group_id: group.id,
                session_date: dateStr,
            };

            if (online) {
                const { error } = await supabase.from('gym_sessions').insert(payload);
                // revert on failure
                if (error) {
                    setMarkedDates((prev) => {
                        const next = { ...prev };
                        delete next[dateStr];
                        return next;
                    });
                }
            } else {
                // queue for later; UNIQUE constraint handles duplicates on replay
                await enqueue({ table: 'gym_sessions', operation: 'insert', payload });
            }
        }
        onToggle();
    };

    if (loading) return <ActivityIndicator style={{ marginTop: 24 }} />;

    return (
        <View style={styles.container}>
            <Text variant="bodySmall" style={styles.hint}>
                tap a day to mark / unmark a gym session
            </Text>
            <Calendar
                markedDates={markedDates}
                onDayPress={handleDayPress}
                theme={{
                    todayTextColor: '#4F46E5',
                    arrowColor: '#4F46E5',
                }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { padding: 8 },
    hint: { textAlign: 'center', marginBottom: 8, opacity: 0.6 },
});
