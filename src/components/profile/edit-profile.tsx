// Edit profile (7.2): a name, a username, a home area and a photo. The photo comes from the system
// picker, which needs no permission. Home is saved on this phone and nowhere else (PRD rule 20).

import { launchImageLibraryAsync } from 'expo-image-picker';
import { Image } from 'expo-image';
import { Check } from 'phosphor-react-native/src/icons/Check';
import { LockSimple } from 'phosphor-react-native/src/icons/LockSimple';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { initialsOf, reasonOf } from '@/components/clip/words';
import { CitySearch } from '@/components/onboarding/city-search';
import { Field } from '@/components/onboarding/field';
import { field } from '@/components/onboarding/sizes';
import { problemWith } from '@/components/onboarding/words';
import type { ProfileData, ProfileSource } from '@/components/profile/data';
import { listed, tripsNear, type TripChange } from '@/components/profile/home-change';
import { avatar, doneButton } from '@/components/profile/sizes';
import { confirm } from '@/components/trip/confirm';
import { PressScale } from '@/components/ui/press-scale';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, sheet, size, space } from '@/constants/layout';
import type { City } from '@/lib/cities';
import { isNearAny, MILES_AROUND_HOME } from '@/lib/homes';
import type { Account } from '@/lib/shapes';

// The database holds the same limits.
const NAME_MAX = 50;
const USERNAME = { min: 3, max: 30 };
/** Long enough that each letter doesn't ask the server. */
const TYPING_PAUSE_MS = 350;
/** What `setProfilePhoto` takes. The picker is asked for a square at this quality to stay under it. */
const PHOTO = { quality: 0.6, mostBytes: 5 * 1024 * 1024 };

type Answer = 'free' | 'taken' | 'unknown';

type EditProfileProps = {
  visible: boolean;
  data: ProfileData;
  source: ProfileSource;
  onClose: () => void;
  /** Something was saved. The sheet closes itself afterwards */
  onSaved: (account: Account) => void;
};

export function EditProfile({ visible, data, source, onClose, onSaved }: EditProfileProps) {
  // A fresh form each time it opens, so a change that was cancelled is gone.
  const [opened, setOpened] = useState(0);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setOpened(opened + 1);
  }
  return (
    <Sheet visible={visible} title="Edit profile" edgeToEdge header={null} onClose={onClose}>
      <Form key={opened} data={data} source={source} onClose={onClose} onSaved={onSaved} />
    </Sheet>
  );
}

function Form({ data, source, onClose, onSaved }: Omit<EditProfileProps, 'visible'>) {
  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { account, homes } = data;
  const [name, setName] = useState(account.name);
  const [username, setUsername] = useState(account.username);
  const [checked, setChecked] = useState<{ username: string; answer: Answer } | null>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [home, setHomeCity] = useState<City | null>(null);
  const [isPickingHome, setIsPickingHome] = useState(false);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const savedHome = homes?.main ?? null;
  const shownHome = home ?? savedHome;
  const hasNewHome = home !== null && home.id !== savedHome?.id;
  const hasNewName = name.trim() !== account.name;
  const hasNewUsername = username !== account.username;
  const isLongEnough = username.length >= USERNAME.min;
  const answer = checked?.username === username ? checked.answer : null;
  // An answer that never came doesn't hold anyone up, because saving checks again.
  const usernameIsFine = !hasNewUsername || (isLongEnough && (answer === 'free' || answer === 'unknown'));
  const hasChanges = hasNewName || hasNewUsername || photoUri !== null || hasNewHome;
  const canSave = name.trim() !== '' && usernameIsFine && !working;

  useEffect(() => {
    if (!hasNewUsername || !isLongEnough) return;
    let isCurrent = true;
    const tell = (next: Answer) => {
      if (isCurrent) setChecked({ username, answer: next });
    };
    const timer = setTimeout(() => {
      source.isUsernameFree(username).then(
        (free) => tell(free ? 'free' : 'taken'),
        (error: unknown) => {
          console.warn('The username could not be checked', error);
          tell('unknown');
        },
      );
    }, TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [source, username, hasNewUsername, isLongEnough]);

  const pickPhoto = async () => {
    setProblem(null);
    try {
      // A square, at a lower quality, because a profile photo can be 5 MB at most.
      const { assets } = await launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: true,
        aspect: [1, 1],
        quality: PHOTO.quality,
      });
      const picked = assets?.[0];
      if (!picked) return;
      if ((picked.fileSize ?? 0) > PHOTO.mostBytes) {
        setProblem('That photo is over 5 MB. Pick a smaller one.');
        return;
      }
      setPhotoUri(picked.uri);
    } catch (error) {
      console.warn('The photo picker did not open', error);
      setProblem('Your photos didn’t open. Try again.');
    }
  };

  const save = async (changes: TripChange[]) => {
    setWorking(true);
    setProblem(null);
    let saved = account;
    try {
      if (photoUri !== null) {
        saved = await source.savePhoto(photoUri);
        setPhotoUri(null);
      }
      if (hasNewName || hasNewUsername) {
        saved = await source.saveNames({
          ...(hasNewName && { name: name.trim() }),
          ...(hasNewUsername && { username }),
        });
      }
      if (home !== null && hasNewHome) {
        // The cities come off the record first. If that stops half way, home has not moved yet,
        // so nothing near it is ever left showing.
        for (const change of changes) {
          if (change.trip) await source.replaceTrip(change.pastTripId, change.trip);
          else await source.removeTrip(change.pastTripId);
        }
        await source.saveHome(account.id, home);
      }
      onSaved(saved);
      onClose();
    } catch (error) {
      const reason = reasonOf(error);
      if (reason === 'not-allowed' && hasNewUsername) setChecked({ username, answer: 'taken' });
      setProblem(
        reason === 'not-allowed' && hasNewUsername
          ? 'Someone took that username a moment ago. Try another.'
          : problemWith(error, 'That didn’t save. Try again.'),
      );
      // Whatever did save, such as the photo, shows on the page behind.
      if (saved !== account) onSaved(saved);
      setWorking(false);
    }
  };

  const done = () => {
    if (!canSave) return;
    if (!hasChanges) return onClose();
    const changes = home !== null && hasNewHome ? tripsNear(data.trips, home) : [];
    if (home === null || changes.length === 0) return void save(changes);
    const names = [...new Set(changes.flatMap((change) => change.leaving))];
    confirm({
      title: `Move home to ${home.name}?`,
      message: `${listed(names)} ${names.length === 1 ? 'is' : 'are'} within ${MILES_AROUND_HOME} miles of it, so ${
        names.length === 1 ? 'it comes' : 'they come'
      } off your globe and your counts. This can’t be undone.`,
      action: 'Move home',
      onConfirm: () => void save(changes),
    });
  };

  const person = { id: account.id, name: name.trim() || account.name, username, photo: null };
  const photo = photoUri ?? account.photo?.url ?? null;

  return (
    // Nearly the whole screen, as 7.2 draws it, whatever is in it.
    <View style={{ minHeight: height - top - sheet.paddingTop - space.s24 }}>
      <View style={styles.header}>
        <PressScale accessibilityLabel="Cancel" hitSlop={space.s12} onPress={onClose} style={styles.side}>
          <Text>Cancel</Text>
        </PressScale>
        <Text type="headline" accessibilityRole="header">
          Edit profile
        </Text>
        <View style={[styles.side, styles.right]}>
          <PressScale
            accessibilityLabel="Done"
            aria-busy={working}
            disabled={!canSave}
            hitSlop={(size.touch - doneButton) / 2}
            onPress={done}
            style={styles.done}>
            {working ? <ActivityIndicator color={colors.bg} /> : <Check size={size.iconSmall} color={colors.bg} weight="bold" />}
          </PressScale>
        </View>
      </View>

      {isPickingHome ? (
        <View style={styles.homeSearch}>
          <Text type="title1" accessibilityRole="header">
            Where is home?
          </Text>
          <CitySearch
            onPick={(next) => {
              const second = homes?.others.find(({ to }) => to === null)?.city;
              setProblem(
                second && second.id !== next.id && isNearAny([next], second)
                  ? `${second.name} is within ${MILES_AROUND_HOME} miles of ${next.name}, so it will be covered by it.`
                  : null,
              );
              setHomeCity(next);
              setIsPickingHome(false);
            }}
          />
          <PressScale accessibilityLabel="Keep home as it is" hitSlop={space.s12} onPress={() => setIsPickingHome(false)} style={styles.keep}>
            <Text type="subhead" color="ink2">
              Keep home as it is
            </Text>
          </PressScale>
        </View>
      ) : (
        <>
          <PressScale
            accessibilityLabel="Change photo"
            disabled={working}
            onPress={() => void pickPhoto()}
            style={styles.photoButton}>
            <View style={styles.photo}>
              {photo !== null ? (
                <Image source={photo} contentFit="cover" style={StyleSheet.absoluteFill} />
              ) : (
                <Text type="headline" allowFontScaling={false} style={avatar.initials}>
                  {initialsOf(person)}
                </Text>
              )}
            </View>
            <Text type="subhead">Change photo</Text>
          </PressScale>

          <View style={styles.fields}>
            <Field
              label="Name"
              value={name}
              onChangeText={(text) => {
                setProblem(null);
                setName(text);
              }}
              maxLength={NAME_MAX}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              returnKeyType="done"
            />
            <Field
              label="Username"
              prefix="@"
              note={<UsernameNote isShort={hasNewUsername && !isLongEnough} answer={hasNewUsername ? answer : null} />}
              value={username}
              onChangeText={(text) => {
                setProblem(null);
                setUsername(text.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, USERNAME.max));
              }}
              autoCapitalize="none"
              autoComplete="off"
              textContentType="none"
              spellCheck={false}
              returnKeyType="done"
            />
            <PressScale
              accessibilityLabel={`Home, ${shownHome?.name ?? 'not set'}, never shown. Change`}
              disabled={working}
              onPress={() => setIsPickingHome(true)}
              style={styles.home}>
              <Text type="footnote" color="ink3">
                Home
              </Text>
              <View style={styles.homeValue}>
                <Text color={shownHome ? 'ink' : 'ink3'} numberOfLines={1} style={[field.value, styles.homeName]}>
                  {shownHome?.name ?? 'Not set'}
                </Text>
                <LockSimple size={14} color={colors.ink3} />
                <Text type="footnote" color="ink3">
                  never shown
                </Text>
              </View>
            </PressScale>
          </View>
          <Text type="footnote" color="ink3" style={styles.note}>
            {`Changing home re-reads which trips count. Nothing within ${MILES_AROUND_HOME} miles of home is ever counted or shown.`}
          </Text>
        </>
      )}
      {problem !== null && (
        <Text type="footnote" color="red" accessibilityLiveRegion="polite" style={styles.note}>
          {problem}
        </Text>
      )}
    </View>
  );
}

function UsernameNote({ isShort, answer }: { isShort: boolean; answer: Answer | null }) {
  if (isShort) {
    return (
      <Text type="footnote" color="ink3">
        {`${USERNAME.min} letters or more`}
      </Text>
    );
  }
  if (answer === 'free') {
    return (
      <View accessible accessibilityLabel="Available" accessibilityLiveRegion="polite" style={styles.free}>
        <Check size={12} color={colors.tide} weight="bold" />
        <Text type="footnote" color="tide">
          available
        </Text>
      </View>
    );
  }
  if (answer === 'taken') {
    return (
      <Text type="footnote" color="red" accessibilityLiveRegion="polite">
        taken
      </Text>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: size.touch,
  },
  // The same width each side, so the title stays in the middle.
  side: {
    minWidth: space.s56 + space.s8,
  },
  right: {
    alignItems: 'flex-end',
  },
  done: {
    width: doneButton,
    height: doneButton,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.ink,
  },
  photoButton: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: space.s12,
    marginTop: space.s12,
  },
  photo: {
    width: avatar.size,
    height: avatar.size,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.capsule,
    backgroundColor: colors.s3,
  },
  fields: {
    gap: space.s12,
    marginTop: space.s24,
  },
  home: {
    borderBottomWidth: size.hairline,
    borderColor: colors.grabber,
  },
  homeValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s4,
    minHeight: field.height,
    paddingBottom: field.paddingBottom,
  },
  homeName: {
    flex: 1,
  },
  note: {
    marginTop: space.s16,
  },
  free: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s4,
  },
  homeSearch: {
    marginTop: space.s16,
  },
  keep: {
    alignSelf: 'flex-start',
    marginTop: space.s16,
  },
});
