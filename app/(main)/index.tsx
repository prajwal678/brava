import React, { useState } from 'react';
import { FlatList, RefreshControl, View, StyleSheet } from 'react-native';
import { Text, ActivityIndicator, Banner } from 'react-native-paper';
import { router } from 'expo-router';
import MonthSelector from '../../src/components/MonthSelector';
import MemberCard from '../../src/components/MemberCard';
import { useMonthlyProgress } from '../../src/hooks/useMonthlyProgress';
import { useAuth } from '../../src/contexts/AuthContext';
import { MonthlyProgress } from '../../src/types';

export default function DashboardScreen() {
    const [month, setMonth] = useState(new Date());
    const { data, loading, refresh } = useMonthlyProgress(month);
    const { profile } = useAuth();
    const [bannerDismissed, setBannerDismissed] = useState(false);

    const needsProfile = !profile?.display_name && !bannerDismissed;

    const renderItem = ({ item }: { item: MonthlyProgress }) => (
        <MemberCard member={item} />
    );

    return (
        <View style={styles.container}>
            {/* prompt to complete profile if display_name is null */}
            <Banner
                visible={needsProfile}
                actions={[
                    { label: 'Later', onPress: () => setBannerDismissed(true) },
                    { label: 'Set name', onPress: () => router.push('/(main)/settings') },
                ]}
                icon="account-alert"
            >
                Set your display name so your friends know who you are.
            </Banner>

            <MonthSelector month={month} onChange={setMonth} />
            {loading && data.length === 0 ? (
                <ActivityIndicator style={styles.loader} />
            ) : (
                <FlatList
                    data={data}
                    keyExtractor={(item) => item.user_id}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl refreshing={loading} onRefresh={refresh} />
                    }
                    ListEmptyComponent={
                        <Text style={styles.empty}>no members yet</Text>
                    }
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f5f5f5' },
    loader: { marginTop: 32 },
    list: { paddingVertical: 8 },
    empty: { textAlign: 'center', marginTop: 32, opacity: 0.5 },
});
