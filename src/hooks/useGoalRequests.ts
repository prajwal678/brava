import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { GoalChangeRequest, GoalChangeVote } from '../types';
import { useGroup } from '../contexts/GroupContext';
import { useAuth } from '../contexts/AuthContext';
import { monthStart } from './useMonthlyProgress';

export function useGoalRequests() {
    const { group } = useGroup();
    const { user } = useAuth();
    const [requests, setRequests] = useState<GoalChangeRequest[]>([]);
    const [votes, setVotes] = useState<Record<string, GoalChangeVote[]>>({});
    const [loading, setLoading] = useState(true);

    const fetch = useCallback(async () => {
        if (!group) return;
        setLoading(true);

        const { data: reqs } = await supabase
            .from('goal_change_requests')
            .select('*')
            .eq('group_id', group.id)
            .order('created_at', { ascending: false });

        const reqList = reqs ?? [];
        setRequests(reqList);

        // fetch all votes for these requests
        if (reqList.length > 0) {
            const ids = reqList.map((r) => r.id);
            const { data: allVotes } = await supabase
                .from('goal_change_votes')
                .select('*')
                .in('request_id', ids);

            const grouped: Record<string, GoalChangeVote[]> = {};
            (allVotes ?? []).forEach((v: GoalChangeVote) => {
                if (!grouped[v.request_id]) grouped[v.request_id] = [];
                grouped[v.request_id].push(v);
            });
            setVotes(grouped);
        } else {
            setVotes({});
        }

        setLoading(false);
    }, [group?.id]);

    useEffect(() => { fetch(); }, [fetch]);

    const submitRequest = async (
        cardioTarget: number,
        gymTarget: number,
        month: Date,
    ) => {
        if (!user || !group) return { error: new Error('not ready') };
        const { error } = await supabase.from('goal_change_requests').insert({
            group_id: group.id,
            requester_id: user.id,
            month_start: monthStart(month),
            proposed_cardio_target_km: cardioTarget,
            proposed_gym_target_sessions: gymTarget,
        });
        if (!error) await fetch();
        return { error: error as Error | null };
    };

    const castVote = async (requestId: string, approve: boolean) => {
        const { data, error } = await supabase.rpc('cast_goal_vote', {
            p_request_id: requestId,
            p_approve: approve,
        });
        if (!error) await fetch();
        return { result: data as string | null, error: error as Error | null };
    };

    return { requests, votes, loading, refresh: fetch, submitRequest, castVote, userId: user?.id };
}
