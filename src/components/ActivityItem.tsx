import React from 'react';
import { StyleSheet } from 'react-native';
import { List, Text } from 'react-native-paper';
import { RecentActivity } from '../types';

interface Props {
    item: RecentActivity;
}

export default function ActivityItem({ item }: Props) {
    const icon = item.activity_type === 'cardio' ? 'run' : 'dumbbell';
    const desc = item.activity_type === 'cardio'
        ? `${Number(item.distance_km).toFixed(1)} km`
        : 'gym session';

    return (
        <List.Item
            title={item.display_name ?? 'unnamed'}
            description={`${desc}  •  ${item.activity_date}`}
            left={(props) => <List.Icon {...props} icon={icon} />}
            style={styles.item}
        />
    );
}

const styles = StyleSheet.create({
    item: { paddingHorizontal: 16 },
});
