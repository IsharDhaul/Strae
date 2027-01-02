// The Clips tab on Profile: every clip the person has posted, with where each one stands and, when
// it was turned down or taken down, why. Deleting one asks first.

import { Image } from 'expo-image';
import { router } from 'expo-router';
import { DotsThree } from 'phosphor-react-native/src/icons/DotsThree';
import { Trash } from 'phosphor-react-native/src/icons/Trash';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ClipSheet, SheetRow, SheetRows } from '@/components/clip/clip-sheet';
import type { ToastMessage } from '@/components/clip/toast';
import { failureWords } from '@/components/clip/words';
import type { ProfileSource } from '@/components/profile/data';
import { TabMessage } from '@/components/profile/tab-message';
import { shortDay, statusOf } from '@/components/profile/words';
import { confirm } from '@/components/trip/confirm';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { joined } from '@/components/trips/words';
import { PressScale } from '@/components/ui/press-scale';
import { FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { disabledOpacity, radius, size, space } from '@/constants/layout';
import type { Account, Upload } from '@/lib/shapes';

type ClipsTabProps = {
  source: ProfileSource;
  account: Pick<Account, 'postingLockedBy'>;
  showToast: (message: ToastMessage) => void;
};

export function ClipsTab({ source, account, showToast }: ClipsTabProps) {
  const { data: uploads, error, reload } = useLoad(source.getUploads);
  const [menu, setMenu] = useState<{ upload: Upload; state: 'open' | 'leaving' } | null>(null);
  const [asksToDelete, setAsksToDelete] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const remove = async (upload: Upload) => {
    setDeleting(upload.id);
    try {
      await source.deleteUpload(upload.id);
      await reload();
      showToast({ text: 'Clip deleted', worked: true });
    } catch (failure) {
      showToast({ text: failureWords(failure, 'delete a clip.', 'The clip wasn’t deleted.') });
    }
    setDeleting(null);
  };

  const ask = (upload: Upload) =>
    confirm({
      title: 'Delete this clip?',
      // Never promises the video is erased at once: a reported or removed clip is kept (PRD section 6.7).
      message:
        'It comes off Strae now and can’t be brought back. Its video is erased afterwards, and a clip that was reported or removed is kept for at least 30 days first.',
      action: 'Delete clip',
      onConfirm: () => void remove(upload),
    });

  if (uploads === null) {
    return error ? (
      <View style={styles.message}>
        <FailedState
          title="Your clips didn’t load"
          message={whatHappened(error, 'Nothing you posted is lost.')}
          onRetry={() => void reload()}
        />
      </View>
    ) : (
      <LoadingState>
        {[0, 1, 2].map((row) => (
          <View key={row} style={styles.row}>
            <LoadingShape width={size.thumbnail} height={size.thumbnail} />
            <View style={styles.loadingWords}>
              <LoadingShape width="70%" height={space.s16} />
              <LoadingShape width="40%" height={space.s12} />
            </View>
          </View>
        ))}
      </LoadingState>
    );
  }

  if (uploads.length === 0) {
    return account.postingLockedBy === 'under-18' ? (
      <TabMessage
        title="Posting opens when you turn 18"
        message="Until then you can make a story card from any trip you’ve finished."
        action={{ label: 'Make a story card', onPress: () => router.push('/cards') }}
      />
    ) : (
      <TabMessage
        title="No clips yet"
        message="Clips you post show up here, with where each one stands."
        action={{ label: 'Post a clip', onPress: () => router.push('/post') }}
      />
    );
  }

  return (
    <View>
      {uploads.map((upload, index) => {
        const { label, detail, needsThem } = statusOf(upload);
        const caption = upload.caption.trim() === '' ? 'No caption yet' : upload.caption;
        const when = shortDay(upload.createdAt);
        return (
          <View key={upload.id}>
            {index > 0 && <View style={styles.hairline} />}
            <View style={[styles.row, deleting === upload.id && styles.leaving]}>
              <View style={styles.picture}>
                {upload.poster && (
                  <Image
                    source={{ uri: upload.poster.url, cacheKey: upload.id }}
                    // Pictures of clips are private, and the default would save them on the phone.
                    cachePolicy="memory"
                    contentFit="cover"
                    style={StyleSheet.absoluteFill}
                  />
                )}
              </View>
              <View
                accessible
                accessibilityLabel={[caption, label, detail, `posted ${when}`].filter(Boolean).join(', ')}
                style={styles.words}>
                <Text numberOfLines={1}>{caption}</Text>
                <Text type={needsThem ? 'subheadStrong' : 'subhead'} color={needsThem ? 'ink' : 'ink2'}>
                  {joined(label, when)}
                </Text>
                {detail !== null && (
                  <Text type="footnote" color="ink2">
                    {detail}
                  </Text>
                )}
              </View>
              <PressScale
                accessibilityLabel={`More about ${caption}`}
                disabled={deleting !== null}
                hitSlop={space.s8}
                onPress={() => setMenu({ upload, state: 'open' })}
                style={styles.more}>
                <DotsThree size={size.icon} color={colors.ink2} weight="bold" />
              </PressScale>
            </View>
          </View>
        );
      })}
      {menu && (
        <ClipSheet
          visible={menu.state === 'open'}
          onClose={() => setMenu({ ...menu, state: 'leaving' })}
          // The alert waits until the menu has gone, because iOS can't show it while a sheet is leaving.
          onClosed={() => {
            setMenu(null);
            if (asksToDelete) ask(menu.upload);
            setAsksToDelete(false);
          }}>
          <SheetRows inset>
            <SheetRow
              title="Delete clip"
              destructive
              leading={<Trash size={size.icon} color={colors.red} />}
              onPress={() => {
                setAsksToDelete(true);
                setMenu({ ...menu, state: 'leaving' });
              }}
            />
          </SheetRows>
        </ClipSheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  message: {
    paddingTop: space.s24,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: size.row,
    paddingVertical: space.s12,
  },
  leaving: {
    opacity: disabledOpacity,
  },
  picture: {
    width: size.thumbnail,
    height: size.thumbnail,
    overflow: 'hidden',
    borderRadius: radius.thumbnail,
    backgroundColor: colors.s2,
  },
  words: {
    flex: 1,
  },
  loadingWords: {
    flex: 1,
    gap: space.s8,
  },
  more: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hairline: {
    height: size.hairline,
    backgroundColor: colors.line,
  },
});
