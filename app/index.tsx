import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../src/contexts/AuthContext';
import { useGroup } from '../src/contexts/GroupContext';

// root index: gate that routes to auth, group-join, or main tabs
export default function Index() {
    const { session, loading: authLoading } = useAuth();
    const { group, loading: groupLoading } = useGroup();

    if (authLoading || groupLoading) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" />
            </View>
        );
    }

    if (!session) return <Redirect href="/(auth)/login" />;
    if (!group) return <Redirect href="/(auth)/join-group" />;
    return <Redirect href="/(main)" />;
}
