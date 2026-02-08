import { Share, Platform } from 'react-native';
import * as Linking from 'expo-linking';

export async function shareInviteLink(code: string) {
    // on web, use the current origin; on native, use the deep link scheme
    const url = Platform.OS === 'web'
        ? `${window.location.origin}/join-group?code=${code}`
        : Linking.createURL(`join-group?code=${code}`);

    await Share.share({
        message: `Join my Brava fitness group: ${url}`,
        url,
    });
}
