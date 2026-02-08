import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { router } from 'expo-router';
import { supabase } from '../../../src/lib/supabase';

// Supabase redirects here after magic link or email confirmation. With detectSessionInUrl
// the client parses the URL and establishes the session; we then send the user into the app.
export default function AuthCallbackScreen() {
    const [status, setStatus] = useState<'loading' | 'done' | 'error'>('loading');

    useEffect(() => {
        let mounted = true;

        async function finish() {
            const { data: { session } } = await supabase.auth.getSession();
            if (!mounted) return;
            if (session) {
                setStatus('done');
                router.replace('/');
            } else {
                setStatus('error');
                setTimeout(() => router.replace('/(auth)/login'), 2000);
            }
        }

        const t = setTimeout(finish, 800);
        return () => {
            mounted = false;
            clearTimeout(t);
        };
    }, []);

    return (
        <View style={styles.container}>
            {status === 'loading' && (
                <>
                    <ActivityIndicator size="large" />
                    <Text style={styles.text}>Signing you in…</Text>
                </>
            )}
            {status === 'done' && <Text style={styles.text}>Redirecting…</Text>}
            {status === 'error' && (
                <Text style={styles.text}>Something went wrong. Sending you back to login.</Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    text: { marginTop: 16 },
});
