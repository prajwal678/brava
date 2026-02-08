import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { GoalChangeVote } from '../types';

interface Props {
    votes: GoalChangeVote[];
}

export default function VoteIndicator({ votes }: Props) {
    const approves = votes.filter((v) => v.approve).length;
    const rejects = votes.filter((v) => !v.approve).length;

    return (
        <View style={styles.row}>
            <Text variant="labelSmall" style={styles.approve}>
                {approves} approve
            </Text>
            <Text variant="labelSmall" style={styles.reject}>
                {rejects} reject
            </Text>
            <Text variant="labelSmall" style={styles.total}>
                {votes.length} voted
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', gap: 12, marginTop: 6 },
    approve: { color: '#10B981' },
    reject: { color: '#EF4444' },
    total: { opacity: 0.5 },
});
