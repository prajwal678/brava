import { Slot } from 'expo-router';
import { PaperProvider, MD3LightTheme } from 'react-native-paper';
import { AuthProvider } from '../src/contexts/AuthContext';
import { GroupProvider } from '../src/contexts/GroupContext';
import { useOfflineQueue } from '../src/hooks/useOfflineQueue';
import { StatusBar } from 'expo-status-bar';

const theme = {
    ...MD3LightTheme,
    colors: {
        ...MD3LightTheme.colors,
        primary: '#4F46E5',
        secondary: '#10B981',
    },
};

function InnerLayout() {
    // activate offline queue replay on reconnect
    useOfflineQueue();
    return (
        <>
            <StatusBar style="dark" />
            <Slot />
        </>
    );
}

export default function RootLayout() {
    return (
        <PaperProvider theme={theme}>
            <AuthProvider>
                <GroupProvider>
                    <InnerLayout />
                </GroupProvider>
            </AuthProvider>
        </PaperProvider>
    );
}
