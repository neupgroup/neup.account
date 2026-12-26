import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CollapsibleHeaderScrollView } from '../../components/layout/collapsible-header-scroll-view';
import { useUserInfo } from '@neup/auth/auth';
import { useAuthSession } from '@neup/auth/AuthSessionProvider';
import { getInitials, getProfile } from '@neup/auth/user-info';
import { Text } from '@neup/components/ui/text';

type ProfileLink = { title: string; description: string; icon: string; route: string };
type ProfileSectionProps = { title: string; links: ProfileLink[]; onOpen: (route: string) => void };

const sections: { title: string; links: ProfileLink[] }[] = [
  { title: 'Your NeupApp', links: [
    { title: 'Apps', description: 'Explore apps and services from Neup.', icon: '▦', route: '/profile/apps' },
    { title: 'Updates', description: 'See recent activity and notifications.', icon: '♧', route: '/updates' },
  ] },
  { title: 'Devices and connectivity', links: [
    { title: 'My devices', description: 'Manage your connected devices.', icon: '▣', route: '/my-devices' },
    { title: 'Connectivity', description: 'View and share Wi-Fi networks.', icon: '◉', route: '/connectivity' },
  ] },
  { title: 'Digital wellbeing', links: [
    { title: 'Digital Time', description: 'See time spent across apps and sites.', icon: '◷', route: '/profile/digitaltime' },
    { title: 'Notifications', description: 'Manage notifications from your devices.', icon: '♧', route: '/profile/notifications' },
  ] },
];

// Renders one grouped profile section in the profile page.
function ProfileSection({ title, links, onOpen }: ProfileSectionProps) {
  return (
    <View style={styles.section}>
      <Text name="title2" style={styles.sectionTitle}>{title}</Text>
      <View style={styles.linkGroup}>
        {links.map((link, index) => (
          <Pressable
            key={link.route}
            accessibilityRole="button"
            accessibilityLabel={link.title}
            onPress={() => onOpen(link.route)}
            style={({ pressed }) => [styles.linkRow, index === 0 && styles.firstLink, index === links.length - 1 && styles.lastLink, index < links.length - 1 && styles.linkDivider, pressed && styles.pressed]}
          >
            <View style={styles.linkIcon}><Text name="regular" style={styles.linkGlyph}>{link.icon}</Text></View>
            <View style={styles.linkCopy}>
              <Text name="title3" style={styles.linkTitle}>{link.title}</Text>
              <Text name="regular" style={styles.linkDescription}>{link.description}</Text>
            </View>
            <Text name="regular" style={styles.chevron}>›</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// Renders the signed-in identity and profile navigation, following NeupEstate's profile layout.
export default function ProfileTab() {
  const router = useRouter();
  const user = useUserInfo();
  const { loading, error, retry } = useAuthSession();
  const profile = getProfile(user);
  const authenticated = user.isAuthenticated;
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const lastProfile = useRef(profile);
  const lastAuthenticated = useRef(authenticated);

  if (!loading) {
    lastProfile.current = profile;
    lastAuthenticated.current = authenticated;
  }
  const shownProfile = loading && lastAuthenticated.current ? lastProfile.current : profile;
  const shownAuthenticated = loading && lastAuthenticated.current ? true : authenticated;
  const displayName = shownProfile.name || shownProfile.neupid || (shownAuthenticated ? 'Your account' : 'Guest User');
  const initials = getInitials(user) || displayName.split(/\s+/).map((part) => Array.from(part)[0] ?? '').slice(0, 2).join('').toUpperCase();

  // Routes profile actions to local app screens and auth flow steps.
  function openRoute(route: string) {
    if (route === '/auth?step=signout') {
      router.push({ pathname: '/auth', params: { step: 'signout' } });
      return;
    }
    router.push(route as never);
  }

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={<Text name="title">Profile</Text>}
        headerStyle={styles.header}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.identity}>
          <View style={styles.avatar}>
            {shownProfile.image && failedImage !== shownProfile.image ? (
              <Image source={{ uri: shownProfile.image }} style={styles.avatarImage} onError={() => setFailedImage(shownProfile.image)} />
            ) : <Text name="title" style={styles.avatarInitials}>{initials || '?'}</Text>}
          </View>
          <View style={styles.identityCopy}>
            <View style={styles.nameLine}>
              <Text name="title" style={styles.name} numberOfLines={1}>{displayName}</Text>
              {loading && <ActivityIndicator size="small" color="#658b4f" />}
            </View>
            {shownProfile.neupid ? <Text name="regular" style={styles.handle}>@{shownProfile.neupid.replace(/^@/, '')}</Text> : null}
            {error ? <Pressable onPress={() => void retry()}><Text name="regular" style={styles.error}>{error} Tap to retry.</Text></Pressable> : null}
          </View>
        </View>

        {!loading && !shownAuthenticated && (
          <Pressable style={({ pressed }) => [styles.signInCard, pressed && styles.pressed]} onPress={() => openRoute('/auth')}>
            <View style={styles.linkCopy}>
              <Text name="title3" style={styles.signInTitle}>Sign in or create an account</Text>
              <Text name="regular" style={styles.signInDescription}>Sign in to get more from your Neup account.</Text>
            </View>
            <Text name="regular" style={styles.chevron}>›</Text>
          </Pressable>
        )}

        {sections.map((section) => <ProfileSection key={section.title} {...section} onOpen={openRoute} />)}
        {shownAuthenticated && (
          <ProfileSection
            title="Account"
            onOpen={openRoute}
            links={[
              { title: 'Account security', description: 'Manage your account security.', icon: '◇', route: '/apps/account' },
              { title: 'Sign out', description: 'Sign out of your NeupID account.', icon: '↪', route: '/auth?step=signout' },
            ]}
          />
        )}
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Defines profile spacing and card styles while keeping the page edge-to-edge.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { paddingHorizontal: 20, paddingTop: 72, paddingBottom: 12, backgroundColor: '#fff' },
  content: { paddingTop: 20, paddingBottom: 32 },
  identity: { minHeight: 104, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 16 },
  avatar: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center', borderRadius: 42, backgroundColor: '#173d35', borderWidth: 4, borderColor: '#eaf2e3' },
  avatarImage: { width: '100%', height: '100%', borderRadius: 42 },
  avatarInitials: { color: '#d6e3ca', fontSize: 25 },
  identityCopy: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { color: '#173d35', flexShrink: 1 },
  handle: { marginTop: 3, color: '#70817c' },
  error: { marginTop: 5, color: '#9b3c35' },
  signInCard: { marginHorizontal: 20, marginTop: 20, padding: 18, borderRadius: 16, backgroundColor: '#eaf2e3', borderWidth: 1, borderColor: '#d7e5d2', flexDirection: 'row', alignItems: 'center' },
  signInTitle: { color: '#173d35' },
  signInDescription: { color: '#557064', marginTop: 5 },
  section: { marginTop: 25 },
  sectionTitle: { color: '#173d35', marginHorizontal: 20, marginBottom: 12 },
  linkGroup: { marginHorizontal: 20, overflow: 'hidden', borderRadius: 16, borderWidth: 1, borderColor: '#e3ebe6', backgroundColor: '#fff' },
  linkRow: { minHeight: 76, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff' },
  firstLink: { borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  lastLink: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  linkDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e3ebe6' },
  linkIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#eaf2e3' },
  linkGlyph: { color: '#173d35', fontSize: 21 },
  linkCopy: { flex: 1, minWidth: 0, marginLeft: 12 },
  linkTitle: { color: '#173d35' },
  linkDescription: { color: '#70817c', fontSize: 12, lineHeight: 17, marginTop: 3 },
  chevron: { color: '#81918b', fontSize: 27, lineHeight: 30, marginLeft: 8 },
  pressed: { opacity: 0.72 },
});
