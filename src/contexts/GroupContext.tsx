import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Group, GroupMember } from '../types';
import { useAuth } from './AuthContext';

interface GroupState {
    group: Group | null;
    membership: GroupMember | null;
    loading: boolean;
    isAdmin: boolean;
    refresh: () => Promise<void>;
    createGroup: (name: string) => Promise<{ error: Error | null }>;
    joinGroup: (inviteCode: string) => Promise<{ error: Error | null }>;
}

const GroupContext = createContext<GroupState | undefined>(undefined);

export function GroupProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const [group, setGroup] = useState<Group | null>(null);
    const [membership, setMembership] = useState<GroupMember | null>(null);
    const [loading, setLoading] = useState(true);

    const fetchMembership = async () => {
        if (!user) {
            setGroup(null);
            setMembership(null);
            setLoading(false);
            return;
        }
        setLoading(true);
        const { data: mem } = await supabase
            .from('group_members')
            .select('*')
            .eq('user_id', user.id)
            .maybeSingle();

        if (mem) {
            setMembership(mem);
            const { data: grp } = await supabase
                .from('groups')
                .select('*')
                .eq('id', mem.group_id)
                .single();
            setGroup(grp);
        } else {
            setMembership(null);
            setGroup(null);
        }
        setLoading(false);
    };

    useEffect(() => {
        fetchMembership();
    }, [user]);

    const createGroup = async (name: string) => {
        if (!user) return { error: new Error('not authenticated') };
        const { data: grp, error: grpErr } = await supabase
            .from('groups')
            .insert({ name })
            .select()
            .single();
        if (grpErr || !grp) return { error: grpErr as Error | null };

        const { error: memErr } = await supabase
            .from('group_members')
            .insert({ group_id: grp.id, user_id: user.id, role: 'admin' });
        if (memErr) return { error: memErr as Error | null };

        await fetchMembership();
        return { error: null };
    };

    const joinGroup = async (inviteCode: string) => {
        if (!user) return { error: new Error('not authenticated') };
        const { data: grp, error: lookupErr } = await supabase
            .from('groups')
            .select('id')
            .eq('invite_code', inviteCode.toUpperCase().trim())
            .maybeSingle();
        if (lookupErr) return { error: lookupErr as Error | null };
        if (!grp) return { error: new Error('invalid invite code') };

        const { error: joinErr } = await supabase
            .from('group_members')
            .insert({ group_id: grp.id, user_id: user.id });
        if (joinErr) return { error: joinErr as Error | null };

        await fetchMembership();
        return { error: null };
    };

    return (
        <GroupContext.Provider
            value={{
                group,
                membership,
                loading,
                isAdmin: membership?.role === 'admin',
                refresh: fetchMembership,
                createGroup,
                joinGroup,
            }}
        >
            {children}
        </GroupContext.Provider>
    );
}

export function useGroup(): GroupState {
    const ctx = useContext(GroupContext);
    if (!ctx) throw new Error('useGroup must be used within GroupProvider');
    return ctx;
}
