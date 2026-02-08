import * as Linking from 'expo-linking';

// deep link prefix for native and web
export const LINKING_PREFIX = Linking.createURL('/');

// url Supabase redirects to after magic link / email confirmation (must be in Supabase Auth redirect URLs)
export function getAuthRedirectUrl(): string {
    if (typeof window !== 'undefined' && (window as unknown as { location?: { origin?: string } }).location?.origin) {
        return `${(window as unknown as { location: { origin: string } }).location.origin}/auth/callback`;
    }
    return Linking.createURL('auth/callback');
}

// parse invite code from a deep link url
export function parseInviteCode(url: string): string | null {
    const parsed = Linking.parse(url);
    if (parsed.path === 'join' && parsed.queryParams?.code) {
        return parsed.queryParams.code as string;
    }
    return null;
}
