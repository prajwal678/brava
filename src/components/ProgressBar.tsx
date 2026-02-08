import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, ProgressBar as PaperBar } from 'react-native-paper';

interface Props {
    label: string;
    current: number;
    target: number;
    unit: string;
}

export default function ProgressBar({ label, current, target, unit }: Props) {
    const pct = target > 0 ? Math.min(current / target, 1) : 0;
    const color = pct >= 1 ? '#10B981' : '#4F46E5';

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text variant="labelMedium">{label}</Text>
                <Text variant="labelSmall">
                    {Number(current).toFixed(1)} / {Number(target).toFixed(1)} {unit}
                </Text>
            </View>
            <PaperBar progress={pct} color={color} style={styles.bar} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { marginVertical: 4 },
    header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
    bar: { height: 6, borderRadius: 3 },
});
