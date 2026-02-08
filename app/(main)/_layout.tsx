import React from 'react';
import { Tabs } from 'expo-router';
import { Icon } from 'react-native-paper';
import { useGroup } from '../../src/contexts/GroupContext';

export default function MainTabLayout() {
    const { isAdmin } = useGroup();

    return (
        <Tabs
            screenOptions={{
                headerTitleAlign: 'center',
                tabBarActiveTintColor: '#4F46E5',
            }}
        >
            <Tabs.Screen
                name="index"
                options={{
                    title: 'Dashboard',
                    tabBarIcon: ({ color, size }) => (
                        <Icon source="view-dashboard" color={color} size={size} />
                    ),
                }}
            />
            <Tabs.Screen
                name="add"
                options={{
                    title: 'Log',
                    tabBarIcon: ({ color, size }) => (
                        <Icon source="plus-circle" color={color} size={size} />
                    ),
                }}
            />
            <Tabs.Screen
                name="feed"
                options={{
                    title: 'Feed',
                    tabBarIcon: ({ color, size }) => (
                        <Icon source="format-list-bulleted" color={color} size={size} />
                    ),
                }}
            />
            <Tabs.Screen
                name="goal-requests"
                options={{
                    title: 'Goals',
                    tabBarIcon: ({ color, size }) => (
                        <Icon source="vote" color={color} size={size} />
                    ),
                }}
            />
            <Tabs.Screen
                name="settings"
                options={{
                    title: 'Settings',
                    tabBarIcon: ({ color, size }) => (
                        <Icon source="cog" color={color} size={size} />
                    ),
                    href: isAdmin ? '/(main)/settings' : null,
                }}
            />
        </Tabs>
    );
}
