import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Button, Text, TextInput, HelperText, Divider } from 'react-native-paper';
import { useLocalSearchParams, router } from 'expo-router';
import { useGroup } from '../../src/contexts/GroupContext';
import { useAuth } from '../../src/contexts/AuthContext';

export default function JoinGroupScreen() {
    const { code } = useLocalSearchParams<{ code?: string }>();
    const { joinGroup, createGroup, group } = useGroup();
    const { signOut } = useAuth();

    const [inviteCode, setInviteCode] = useState(code ?? '');
    const [groupName, setGroupName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [showCreate, setShowCreate] = useState(false);

    // if deep link provides code, auto-populate
    useEffect(() => {
        if (code) setInviteCode(code);
    }, [code]);

    // if group is now set, redirect to main
    useEffect(() => {
        if (group) router.replace('/(main)');
    }, [group]);

    const handleJoin = async () => {
        setError('');
        if (!inviteCode.trim()) { setError('enter an invite code'); return; }
        setLoading(true);
        const { error: e } = await joinGroup(inviteCode);
        if (e) setError(e.message);
        setLoading(false);
    };

    const handleCreate = async () => {
        setError('');
        if (!groupName.trim()) { setError('enter a group name'); return; }
        setLoading(true);
        const { error: e } = await createGroup(groupName.trim());
        if (e) setError(e.message);
        setLoading(false);
    };

    return (
        <View style={styles.container}>
            <Text variant="headlineSmall" style={styles.title}>Join or create a group</Text>

            {!showCreate ? (
                <>
                    <TextInput
                        label="Invite code"
                        value={inviteCode}
                        onChangeText={setInviteCode}
                        autoCapitalize="characters"
                        mode="outlined"
                        style={styles.input}
                    />
                    <Button
                        mode="contained"
                        onPress={handleJoin}
                        loading={loading}
                        disabled={loading}
                        style={styles.button}
                    >
                        Join group
                    </Button>

                    <Divider style={styles.divider} />

                    <Button mode="outlined" onPress={() => { setShowCreate(true); setError(''); }}>
                        Create a new group
                    </Button>
                </>
            ) : (
                <>
                    <TextInput
                        label="Group name"
                        value={groupName}
                        onChangeText={setGroupName}
                        mode="outlined"
                        style={styles.input}
                    />
                    <Button
                        mode="contained"
                        onPress={handleCreate}
                        loading={loading}
                        disabled={loading}
                        style={styles.button}
                    >
                        Create group
                    </Button>

                    <Divider style={styles.divider} />

                    <Button mode="outlined" onPress={() => { setShowCreate(false); setError(''); }}>
                        Join existing group instead
                    </Button>
                </>
            )}

            {!!error && (
                <HelperText type="error" visible style={styles.error}>{error}</HelperText>
            )}

            <Button
                mode="text"
                onPress={signOut}
                style={styles.signOut}
            >
                Sign out
            </Button>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#fff' },
    title: { textAlign: 'center', marginBottom: 24 },
    input: { marginBottom: 12 },
    button: { marginTop: 4 },
    divider: { marginVertical: 20 },
    error: { marginTop: 8 },
    signOut: { marginTop: 32 },
});
