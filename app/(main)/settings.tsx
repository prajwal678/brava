import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Divider, HelperText, Snackbar, Text, TextInput } from 'react-native-paper';
import { supabase } from '../../src/lib/supabase';
import { useGroup } from '../../src/contexts/GroupContext';
import { useAuth } from '../../src/contexts/AuthContext';
import { shareInviteLink } from '../../src/services/shareInvite';
import { GoalChangeRequest } from '../../src/types';

export default function SettingsScreen() {
    const { group, isAdmin, refresh } = useGroup();
    const { signOut, profile, refreshProfile } = useAuth();

    // profile fields
    const [displayName, setDisplayName] = useState(profile?.display_name ?? '');

    // group defaults
    const [cardioTarget, setCardioTarget] = useState('');
    const [gymTarget, setGymTarget] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [snack, setSnack] = useState('');

    // admin: pending goal requests
    const [pendingRequests, setPendingRequests] = useState<GoalChangeRequest[]>([]);

    useEffect(() => {
        if (group) {
            setCardioTarget(String(group.default_cardio_target_km));
            setGymTarget(String(group.default_gym_target_sessions));
        }
    }, [group]);

    useEffect(() => {
        setDisplayName(profile?.display_name ?? '');
    }, [profile]);

    const fetchPendingRequests = useCallback(async () => {
        if (!group || !isAdmin) return;
        const { data } = await supabase
            .from('goal_change_requests')
            .select('*')
            .eq('group_id', group.id)
            .eq('status', 'pending')
            .order('created_at', { ascending: false });
        setPendingRequests(data ?? []);
    }, [group?.id, isAdmin]);

    useEffect(() => { fetchPendingRequests(); }, [fetchPendingRequests]);

    const handleSaveProfile = async () => {
        if (!profile) return;
        setLoading(true);
        const { error: err } = await supabase
            .from('profiles')
            .update({ display_name: displayName.trim() || null, updated_at: new Date().toISOString() })
            .eq('id', profile.id);
        if (err) setError(err.message);
        else { setSnack('profile updated'); await refreshProfile(); }
        setLoading(false);
    };

    const handleSaveGoals = async () => {
        if (!group) return;
        setError('');
        const c = parseFloat(cardioTarget);
        const g = parseInt(gymTarget, 10);
        if (isNaN(c) || c < 0) { setError('invalid cardio target'); return; }
        if (isNaN(g) || g < 0) { setError('invalid gym target'); return; }

        setLoading(true);
        const { error: err } = await supabase
            .from('groups')
            .update({
                default_cardio_target_km: c,
                default_gym_target_sessions: g,
                updated_at: new Date().toISOString(),
            })
            .eq('id', group.id);
        if (err) setError(err.message);
        else { setSnack('group defaults updated'); await refresh(); }
        setLoading(false);
    };

    // admin force-resolve a pending goal request
    const handleForceResolve = async (req: GoalChangeRequest, approve: boolean) => {
        if (!group) return;
        setLoading(true);

        if (approve) {
            // apply the override into monthly_goals
            await supabase.from('monthly_goals').upsert({
                group_id: group.id,
                user_id: req.requester_id,
                month_start: req.month_start,
                cardio_target_km: req.proposed_cardio_target_km,
                gym_target_sessions: req.proposed_gym_target_sessions,
            }, { onConflict: 'group_id,user_id,month_start' });
        }

        await supabase
            .from('goal_change_requests')
            .update({ status: approve ? 'approved' : 'rejected', resolved_at: new Date().toISOString() })
            .eq('id', req.id);

        setSnack(approve ? 'request approved' : 'request rejected');
        await fetchPendingRequests();
        setLoading(false);
    };

    const handleRegenCode = async () => {
        if (!group) return;
        setLoading(true);
        const { data, error: err } = await supabase.rpc('generate_invite_code');
        if (err || !data) { setError(err?.message ?? 'failed'); setLoading(false); return; }
        await supabase.from('groups').update({ invite_code: data }).eq('id', group.id);
        await refresh();
        setSnack('invite code regenerated');
        setLoading(false);
    };

    const handleShare = () => {
        if (group) shareInviteLink(group.invite_code);
    };

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            {/* profile section */}
            <Text variant="titleMedium" style={styles.section}>Profile</Text>
            <TextInput
                label="Display name"
                value={displayName}
                onChangeText={setDisplayName}
                mode="outlined"
                style={styles.input}
            />
            <Button mode="contained" onPress={handleSaveProfile} loading={loading} disabled={loading}>
                Save profile
            </Button>

            <Divider style={styles.divider} />

            {/* group settings (admin only) */}
            {isAdmin && group && (
                <>
                    <Text variant="titleMedium" style={styles.section}>Group defaults</Text>
                    <TextInput
                        label="Monthly cardio target (km)"
                        value={cardioTarget}
                        onChangeText={setCardioTarget}
                        keyboardType="decimal-pad"
                        mode="outlined"
                        style={styles.input}
                    />
                    <TextInput
                        label="Monthly gym target (sessions)"
                        value={gymTarget}
                        onChangeText={setGymTarget}
                        keyboardType="number-pad"
                        mode="outlined"
                        style={styles.input}
                    />
                    <Button mode="contained" onPress={handleSaveGoals} loading={loading} disabled={loading}>
                        Save defaults
                    </Button>

                    <Divider style={styles.divider} />

                    <Text variant="titleMedium" style={styles.section}>Invite code</Text>
                    <Text variant="headlineSmall" style={styles.code}>{group.invite_code}</Text>
                    <View style={styles.row}>
                        <Button mode="outlined" onPress={handleShare} style={styles.flex}>
                            Share link
                        </Button>
                        <Button mode="outlined" onPress={handleRegenCode} loading={loading} style={styles.flex}>
                            Regenerate
                        </Button>
                    </View>

                    <Divider style={styles.divider} />

                    {/* admin: manage pending goal change requests */}
                    <Text variant="titleMedium" style={styles.section}>
                        Pending goal requests ({pendingRequests.length})
                    </Text>
                    {pendingRequests.length === 0 ? (
                        <Text variant="bodySmall" style={styles.emptyHint}>
                            no pending requests
                        </Text>
                    ) : (
                        pendingRequests.map((req) => (
                            <Card key={req.id} style={styles.requestCard}>
                                <Card.Content>
                                    <Text variant="bodySmall">
                                        user: {req.requester_id.slice(0, 8)}...
                                    </Text>
                                    <Text variant="bodySmall">
                                        month: {req.month_start}
                                    </Text>
                                    <Text variant="bodySmall">
                                        proposed: {req.proposed_cardio_target_km} km / {req.proposed_gym_target_sessions} sessions
                                    </Text>
                                    <View style={styles.requestActions}>
                                        <Button
                                            mode="contained"
                                            compact
                                            onPress={() => handleForceResolve(req, true)}
                                            disabled={loading}
                                            style={styles.flex}
                                        >
                                            Force approve
                                        </Button>
                                        <Button
                                            mode="outlined"
                                            compact
                                            onPress={() => handleForceResolve(req, false)}
                                            disabled={loading}
                                            style={styles.flex}
                                            textColor="#EF4444"
                                        >
                                            Force reject
                                        </Button>
                                    </View>
                                </Card.Content>
                            </Card>
                        ))
                    )}
                </>
            )}

            {!!error && <HelperText type="error" visible>{error}</HelperText>}

            <Divider style={styles.divider} />

            <Button mode="text" onPress={signOut} textColor="#EF4444">
                Sign out
            </Button>

            <Snackbar visible={!!snack} onDismiss={() => setSnack('')} duration={2000}>
                {snack}
            </Snackbar>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#fff' },
    content: { padding: 24, paddingBottom: 48 },
    section: { marginBottom: 12, fontWeight: '600' },
    input: { marginBottom: 12 },
    divider: { marginVertical: 20 },
    code: { textAlign: 'center', letterSpacing: 4, marginBottom: 12 },
    row: { flexDirection: 'row', gap: 8 },
    flex: { flex: 1 },
    emptyHint: { opacity: 0.5, textAlign: 'center' },
    requestCard: { marginBottom: 10 },
    requestActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
});
