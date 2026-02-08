import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Card, Text, Button, Chip } from 'react-native-paper';
import { GoalChangeRequest, GoalChangeVote } from '../types';
import VoteIndicator from './VoteIndicator';

interface Props {
    request: GoalChangeRequest;
    votes: GoalChangeVote[];
    currentUserId: string | undefined;
    onVote: (requestId: string, approve: boolean) => void;
}

export default function GoalRequestCard({ request, votes, currentUserId, onVote }: Props) {
    const isPending = request.status === 'pending';
    const isRequester = currentUserId === request.requester_id;
    const myVote = votes.find((v) => v.voter_id === currentUserId);

    const statusColor = request.status === 'approved'
        ? '#10B981'
        : request.status === 'rejected'
            ? '#EF4444'
            : '#F59E0B';

    return (
        <Card style={styles.card}>
            <Card.Content>
                <View style={styles.header}>
                    <Text variant="titleSmall">
                        {request.requester_name ?? request.requester_id.slice(0, 8)}
                    </Text>
                    <Chip compact textStyle={{ fontSize: 11 }} style={{ backgroundColor: statusColor + '22' }}>
                        {request.status}
                    </Chip>
                </View>

                <Text variant="bodySmall" style={styles.detail}>
                    month: {request.month_start}
                </Text>
                <Text variant="bodySmall" style={styles.detail}>
                    proposed cardio: {request.proposed_cardio_target_km} km  |  gym: {request.proposed_gym_target_sessions} sessions
                </Text>

                <VoteIndicator votes={votes} />

                {isPending && !isRequester && (
                    <View style={styles.actions}>
                        <Button
                            mode={myVote?.approve === true ? 'contained' : 'outlined'}
                            compact
                            onPress={() => onVote(request.id, true)}
                            style={styles.voteBtn}
                        >
                            Approve
                        </Button>
                        <Button
                            mode={myVote?.approve === false ? 'contained' : 'outlined'}
                            compact
                            onPress={() => onVote(request.id, false)}
                            style={styles.voteBtn}
                            buttonColor={myVote?.approve === false ? '#EF4444' : undefined}
                        >
                            Reject
                        </Button>
                    </View>
                )}

                {isPending && isRequester && (
                    <Text variant="labelSmall" style={styles.waiting}>waiting for votes...</Text>
                )}
            </Card.Content>
        </Card>
    );
}

const styles = StyleSheet.create({
    card: { marginHorizontal: 16, marginVertical: 6 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    detail: { opacity: 0.7, marginBottom: 2 },
    actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
    voteBtn: { flex: 1 },
    waiting: { marginTop: 8, opacity: 0.5, textAlign: 'center' },
});
