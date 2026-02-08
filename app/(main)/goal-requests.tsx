import React, { useState } from 'react';
import { FlatList, RefreshControl, View, StyleSheet } from 'react-native';
import { Text, FAB, Portal, Modal, TextInput, Button, HelperText, ActivityIndicator } from 'react-native-paper';
import GoalRequestCard from '../../src/components/GoalRequestCard';
import { useGoalRequests } from '../../src/hooks/useGoalRequests';
import { GoalChangeRequest } from '../../src/types';

export default function GoalRequestsScreen() {
    const { requests, votes, loading, refresh, submitRequest, castVote, userId } = useGoalRequests();
    const [showForm, setShowForm] = useState(false);
    const [cardio, setCardio] = useState('');
    const [gym, setGym] = useState('');
    const [formLoading, setFormLoading] = useState(false);
    const [formError, setFormError] = useState('');

    const handleSubmit = async () => {
        setFormError('');
        const c = parseFloat(cardio);
        const g = parseInt(gym, 10);
        if (isNaN(c) || c < 0) { setFormError('invalid cardio target'); return; }
        if (isNaN(g) || g < 0) { setFormError('invalid gym target'); return; }

        setFormLoading(true);
        const { error } = await submitRequest(c, g, new Date());
        if (error) {
            setFormError(error.message);
        } else {
            setShowForm(false);
            setCardio('');
            setGym('');
        }
        setFormLoading(false);
    };

    const handleVote = async (requestId: string, approve: boolean) => {
        await castVote(requestId, approve);
    };

    const renderItem = ({ item }: { item: GoalChangeRequest }) => (
        <GoalRequestCard
            request={item}
            votes={votes[item.id] ?? []}
            currentUserId={userId}
            onVote={handleVote}
        />
    );

    return (
        <View style={styles.container}>
            {loading && requests.length === 0 ? (
                <ActivityIndicator style={styles.loader} />
            ) : (
                <FlatList
                    data={requests}
                    keyExtractor={(item) => item.id}
                    renderItem={renderItem}
                    refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
                    ListEmptyComponent={
                        <Text style={styles.empty}>no goal change requests</Text>
                    }
                />
            )}

            <FAB
                icon="plus"
                style={styles.fab}
                onPress={() => setShowForm(true)}
                label="Request change"
            />

            <Portal>
                <Modal
                    visible={showForm}
                    onDismiss={() => setShowForm(false)}
                    contentContainerStyle={styles.modal}
                >
                    <Text variant="titleMedium" style={styles.modalTitle}>
                        Propose goal change (this month)
                    </Text>
                    <TextInput
                        label="Cardio target (km)"
                        value={cardio}
                        onChangeText={setCardio}
                        keyboardType="decimal-pad"
                        mode="outlined"
                        style={styles.input}
                    />
                    <TextInput
                        label="Gym target (sessions)"
                        value={gym}
                        onChangeText={setGym}
                        keyboardType="number-pad"
                        mode="outlined"
                        style={styles.input}
                    />
                    {!!formError && <HelperText type="error" visible>{formError}</HelperText>}
                    <Button
                        mode="contained"
                        onPress={handleSubmit}
                        loading={formLoading}
                        disabled={formLoading}
                        style={styles.submitBtn}
                    >
                        Submit request
                    </Button>
                </Modal>
            </Portal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f5f5f5' },
    loader: { marginTop: 32 },
    empty: { textAlign: 'center', marginTop: 32, opacity: 0.5 },
    fab: { position: 'absolute', right: 16, bottom: 16 },
    modal: { backgroundColor: '#fff', margin: 24, padding: 24, borderRadius: 12 },
    modalTitle: { marginBottom: 16 },
    input: { marginBottom: 12 },
    submitBtn: { marginTop: 4 },
});
