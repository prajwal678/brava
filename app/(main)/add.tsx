import React, { useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { SegmentedButtons, Snackbar } from 'react-native-paper';
import CardioForm from '../../src/components/CardioForm';
import GymCalendar from '../../src/components/GymCalendar';

export default function AddActivityScreen() {
    const [tab, setTab] = useState<'cardio' | 'gym'>('cardio');
    const [snack, setSnack] = useState(false);

    const handleSuccess = () => setSnack(true);

    return (
        <View style={styles.container}>
            <SegmentedButtons
                value={tab}
                onValueChange={(v) => setTab(v as 'cardio' | 'gym')}
                buttons={[
                    { value: 'cardio', label: 'Cardio' },
                    { value: 'gym', label: 'Gym' },
                ]}
                style={styles.tabs}
            />

            <ScrollView>
                {tab === 'cardio' ? (
                    <CardioForm onSuccess={handleSuccess} />
                ) : (
                    <GymCalendar onToggle={handleSuccess} />
                )}
            </ScrollView>

            <Snackbar
                visible={snack}
                onDismiss={() => setSnack(false)}
                duration={2000}
            >
                logged successfully
            </Snackbar>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#fff' },
    tabs: { margin: 16 },
});
