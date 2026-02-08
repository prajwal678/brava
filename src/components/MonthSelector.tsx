import React from 'react';
import { View, StyleSheet } from 'react-native';
import { IconButton, Text } from 'react-native-paper';

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

interface Props {
    month: Date;
    onChange: (next: Date) => void;
}

export default function MonthSelector({ month, onChange }: Props) {
    const label = `${MONTH_NAMES[month.getMonth()]} ${month.getFullYear()}`;
    const isCurrentMonth =
        month.getMonth() === new Date().getMonth() &&
        month.getFullYear() === new Date().getFullYear();

    const prev = () => {
        const d = new Date(month);
        d.setMonth(d.getMonth() - 1);
        onChange(d);
    };

    const next = () => {
        if (isCurrentMonth) return;
        const d = new Date(month);
        d.setMonth(d.getMonth() + 1);
        onChange(d);
    };

    return (
        <View style={styles.row}>
            <IconButton icon="chevron-left" onPress={prev} />
            <Text variant="titleMedium" style={styles.label}>{label}</Text>
            <IconButton icon="chevron-right" onPress={next} disabled={isCurrentMonth} />
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
    label: { minWidth: 160, textAlign: 'center' },
});
