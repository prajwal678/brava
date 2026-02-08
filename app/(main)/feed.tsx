import React from 'react';
import { FlatList, RefreshControl, View, StyleSheet } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import ActivityItem from '../../src/components/ActivityItem';
import { useActivityFeed } from '../../src/hooks/useActivityFeed';
import { RecentActivity } from '../../src/types';

export default function FeedScreen() {
    const { data, loading, refresh } = useActivityFeed();

    return (
        <View style={styles.container}>
            {loading && data.length === 0 ? (
                <ActivityIndicator style={styles.loader} />
            ) : (
                <FlatList
                    data={data}
                    keyExtractor={(item, idx) => `${item.user_id}-${item.activity_date}-${item.activity_type}-${idx}`}
                    renderItem={({ item }: { item: RecentActivity }) => <ActivityItem item={item} />}
                    refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
                    ListEmptyComponent={
                        <Text style={styles.empty}>no recent activity</Text>
                    }
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#fff' },
    loader: { marginTop: 32 },
    empty: { textAlign: 'center', marginTop: 32, opacity: 0.5 },
});
