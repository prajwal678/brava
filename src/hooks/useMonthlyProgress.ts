import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { MonthlyProgress } from '../types';
import { useGroup } from '../contexts/GroupContext';

// returns the first day of a month as YYYY-MM-DD
export function monthStart(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
}

export function useMonthlyProgress(month: Date) {
    const { group } = useGroup();
    const [data, setData] = useState<MonthlyProgress[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetch = useCallback(async () => {
        if (!group) return;
        setLoading(true);
        setError(null);

        const { data: rows, error: err } = await supabase.rpc('get_monthly_progress', {
            target_group_id: group.id,
            target_month: monthStart(month),
        });

        if (err) {
            setError(err.message);
        } else {
            setData(rows ?? []);
        }
        setLoading(false);
    }, [group?.id, month.getFullYear(), month.getMonth()]);

    useEffect(() => { fetch(); }, [fetch]);

    return { data, loading, error, refresh: fetch };
}
