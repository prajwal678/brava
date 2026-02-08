import React from 'react';
import { StyleSheet } from 'react-native';
import { Card, Text } from 'react-native-paper';
import { MonthlyProgress } from '../types';
import ProgressBar from './ProgressBar';

interface Props {
    member: MonthlyProgress;
}

export default function MemberCard({ member }: Props) {
    return (
        <Card style={styles.card}>
            <Card.Content>
                <Text variant="titleSmall" style={styles.name}>
                    {member.display_name ?? 'unnamed'}
                </Text>
                <ProgressBar
                    label="Cardio"
                    current={member.cardio_completed}
                    target={member.cardio_target}
                    unit="km"
                />
                <ProgressBar
                    label="Gym"
                    current={member.gym_completed}
                    target={member.gym_target}
                    unit="sessions"
                />
            </Card.Content>
        </Card>
    );
}

const styles = StyleSheet.create({
    card: { marginHorizontal: 16, marginVertical: 6 },
    name: { marginBottom: 6, fontWeight: '600' },
});
