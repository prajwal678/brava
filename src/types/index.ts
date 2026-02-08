export interface Profile {
    id: string;
    email: string;
    display_name: string | null;
    avatar_url: string | null;
    created_at: string;
    updated_at: string;
}

export interface Group {
    id: string;
    name: string;
    invite_code: string;
    default_cardio_target_km: number;
    default_gym_target_sessions: number;
    created_at: string;
    updated_at: string;
}

export interface GroupMember {
    id: string;
    group_id: string;
    user_id: string;
    role: 'admin' | 'member';
    joined_at: string;
}

export interface MonthlyGoal {
    id: string;
    group_id: string;
    user_id: string;
    month_start: string;
    cardio_target_km: number;
    gym_target_sessions: number;
    created_at: string;
    updated_at: string;
}

export interface GoalChangeRequest {
    id: string;
    group_id: string;
    requester_id: string;
    month_start: string;
    proposed_cardio_target_km: number;
    proposed_gym_target_sessions: number;
    status: 'pending' | 'approved' | 'rejected';
    created_at: string;
    resolved_at: string | null;
    // joined fields
    requester_name?: string;
    votes_for?: number;
    votes_against?: number;
    total_voters?: number;
}

export interface GoalChangeVote {
    id: string;
    request_id: string;
    voter_id: string;
    approve: boolean;
    created_at: string;
}

export interface CardioEntry {
    id: string;
    user_id: string;
    group_id: string;
    activity_date: string;
    distance_km: number;
    strava_url: string | null;
    created_at: string;
    updated_at: string;
}

export interface GymSession {
    id: string;
    user_id: string;
    group_id: string;
    session_date: string;
    created_at: string;
}

export interface MonthlyProgress {
    user_id: string;
    display_name: string | null;
    cardio_completed: number;
    cardio_target: number;
    gym_completed: number;
    gym_target: number;
}

export interface RecentActivity {
    user_id: string;
    display_name: string | null;
    activity_type: 'cardio' | 'gym';
    activity_date: string;
    distance_km: number | null;
    created_at: string;
}

// offline queue item shape
export interface QueuedOperation {
    id: string;
    table: string;
    operation: 'insert' | 'delete';
    payload: Record<string, unknown>;
    created_at: string;
}
