import React, { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Button, Text, TextInput, HelperText, SegmentedButtons } from 'react-native-paper';
import { useAuth } from '../../src/contexts/AuthContext';

export default function LoginScreen() {
    const { signUp, signIn, signInWithOtp } = useAuth();
    const [mode, setMode] = useState<'login' | 'signup' | 'magic'>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [otpSent, setOtpSent] = useState(false);

    const handleSubmit = async () => {
        setError('');
        if (!email.trim()) { setError('email is required'); return; }
        if (mode !== 'magic' && !password) { setError('password is required'); return; }

        setLoading(true);
        let result: { error: Error | null };

        if (mode === 'magic') {
            result = await signInWithOtp(email.trim());
            if (!result.error) setOtpSent(true);
        } else if (mode === 'signup') {
            result = await signUp(email.trim(), password);
        } else {
            result = await signIn(email.trim(), password);
        }

        if (result.error) {
            const msg = result.error.message;
            setError(
                msg.toLowerCase().includes('invalid login')
                    ? `${msg} If you just signed up, confirm your email first (check your inbox), then sign in.`
                    : msg,
            );
        } else if (mode === 'signup') {
            setError('');
            setLoading(false);
            return;
        }
        setLoading(false);
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <View style={styles.inner}>
                <Text variant="headlineMedium" style={styles.title}>Brava</Text>
                <Text variant="bodyMedium" style={styles.subtitle}>
                    fitness accountability with friends
                </Text>

                <SegmentedButtons
                    value={mode}
                    onValueChange={(v) => { setMode(v as typeof mode); setError(''); setOtpSent(false); }}
                    buttons={[
                        { value: 'login', label: 'Sign in' },
                        { value: 'signup', label: 'Sign up' },
                        { value: 'magic', label: 'Magic link' },
                    ]}
                    style={styles.segments}
                />

                <TextInput
                    label="Email"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    mode="outlined"
                    style={styles.input}
                />

                {mode !== 'magic' && (
                    <TextInput
                        label="Password"
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                        mode="outlined"
                        style={styles.input}
                    />
                )}

                {!!error && (
                    <HelperText type="error" visible style={styles.errorBlock}>{error}</HelperText>
                )}

                {mode === 'signup' && !error && !loading && (
                    <HelperText type="info" visible>
                        after sign up, check your email to confirm your account (if enabled), then sign in
                    </HelperText>
                )}

                {otpSent && mode === 'magic' && (
                    <HelperText type="info" visible>
                        check your email for the magic link
                    </HelperText>
                )}

                <Button
                    mode="contained"
                    onPress={handleSubmit}
                    loading={loading}
                    disabled={loading}
                    style={styles.button}
                >
                    {mode === 'magic' ? 'Send magic link' : mode === 'signup' ? 'Create account' : 'Sign in'}
                </Button>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#fff' },
    inner: { flex: 1, justifyContent: 'center', padding: 24 },
    title: { textAlign: 'center', fontWeight: 'bold' },
    subtitle: { textAlign: 'center', marginBottom: 32, opacity: 0.6 },
    segments: { marginBottom: 24 },
    input: { marginBottom: 12 },
    button: { marginTop: 8 },
    errorBlock: { marginBottom: 4 },
});
