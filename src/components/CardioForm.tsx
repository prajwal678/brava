import React, { useState } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { Button, TextInput, HelperText, Text } from 'react-native-paper';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from '../lib/supabase';
import { enqueue } from '../services/offlineQueue';
import { useAuth } from '../contexts/AuthContext';
import { useGroup } from '../contexts/GroupContext';

interface Props {
    onSuccess: () => void;
}

function todayStr(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function CardioForm({ onSuccess }: Props) {
    const { user } = useAuth();
    const { group } = useGroup();
    const [date, setDate] = useState(todayStr());
    const [distance, setDistance] = useState('');
    const [stravaUrl, setStravaUrl] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async () => {
        setError('');
        const km = parseFloat(distance);
        if (isNaN(km) || km <= 0) { setError('enter a valid distance > 0'); return; }
        if (!date.match(/^\d{4}-\d{2}-\d{2}$/)) { setError('enter date as YYYY-MM-DD'); return; }
        if (!user || !group) return;

        setLoading(true);
        const payload = {
            user_id: user.id,
            group_id: group.id,
            activity_date: date,
            distance_km: km,
            strava_url: stravaUrl.trim() || null,
        };

        const net = await NetInfo.fetch();
        const online = net.isConnected && net.isInternetReachable !== false;

        if (online) {
            const { error: err } = await supabase.from('cardio_entries').insert(payload);
            if (err) { setError(err.message); setLoading(false); return; }
        } else {
            await enqueue({ table: 'cardio_entries', operation: 'insert', payload });
        }

        setDistance('');
        setStravaUrl('');
        onSuccess();
        setLoading(false);
    };

    return (
        <View style={styles.container}>
            <TextInput
                label="Date (YYYY-MM-DD)"
                value={date}
                onChangeText={setDate}
                mode="outlined"
                style={styles.input}
            />
            <TextInput
                label="Distance (km)"
                value={distance}
                onChangeText={setDistance}
                keyboardType="decimal-pad"
                mode="outlined"
                style={styles.input}
            />
            <TextInput
                label="Strava URL (optional)"
                value={stravaUrl}
                onChangeText={setStravaUrl}
                autoCapitalize="none"
                mode="outlined"
                style={styles.input}
            />
            {!!error && <HelperText type="error" visible>{error}</HelperText>}
            <Button
                mode="contained"
                onPress={handleSubmit}
                loading={loading}
                disabled={loading}
                style={styles.button}
            >
                Log cardio
            </Button>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { padding: 16 },
    input: { marginBottom: 12 },
    button: { marginTop: 4 },
});
