import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { RecentActivity } from '../types';
import { useGroup } from '../contexts/GroupContext';

export function useActivityFeed(limit = 30) {
    const { group } = useGroup();
    const [data, setData] = useState<RecentActivity[]>([]);
    const [loading, setLoading] = useState(true);

    const fetch = useCallback(async () => {
        if (!group) return;
        setLoading(true);
        const { data: rows } = await supabase.rpc('get_recent_activity', {
            target_group_id: group.id,
            limit_count: limit,
        });
        setData(rows ?? []);
        setLoading(false);
    }, [group?.id, limit]);

    useEffect(() => { fetch(); }, [fetch]);

    return { data, loading, refresh: fetch };
}
