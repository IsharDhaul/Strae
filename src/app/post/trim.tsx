import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Image as ImageIcon } from 'phosphor-react-native/src/icons/Image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDrafts, type Draft } from '@/components/post/drafts';
import { LoadedEditor } from '@/components/post/loaded-editor';
import { PostHeader } from '@/components/post/post-header';
import { clock } from '@/components/post/words';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { BackButton } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { screenMargin, size, space } from '@/constants/layout';

/** Mock 6.4: drag either end of the strip, and choose the frame shown in grids. */
export default function TrimScreen() {
  const { drafts } = useDrafts();
  const clip = Number(useLocalSearchParams<{ clip: string }>().clip);
  const draft = drafts[clip];
  // Opened by a link, or reloaded: there is no clip to trim.
  if (!draft) return <Redirect href="/post" />;
  return <Trim draft={draft} clip={clip} total={drafts.length} />;
}

function Trim({ draft, clip, total }: { draft: Draft; clip: number; total: number }) {
  const { update } = useDrafts();
  const [choosingCover, setChoosingCover] = useState(false);
  const { video, start, end } = draft;
  const change = (changes: Parameters<typeof update>[1]) => update(video.id, changes);
  // A trim can cut off the frame chosen before it.
  const cover = Math.min(Math.max(draft.cover ?? start, start), end);

  return (
    <View style={styles.screen}>
      {/* The length below comes from the two times as shown, so they always add up. */}
      <PostHeader
        left={<BackButton />}
        title={`Clip ${clip + 1} of ${total}`}
        action={{ label: 'Next', onPress: () => router.push({ pathname: '/post/details', params: { clip } }) }}
      />
      <LoadedEditor
        video={video}
        range={{ start, end }}
        onRange={change}
        moment={
          choosingCover
            ? { label: 'Cover', second: cover, onChange: (second) => change({ cover: second }) }
            : undefined
        }
      />
      <View style={styles.under}>
        <Text type="subhead" color="ink2">
          {choosingCover ? `Cover at ${clock(cover - start)}` : `${Math.floor(end) - Math.floor(start)} seconds`}
        </Text>
        <PressScale
          accessibilityLabel={choosingCover ? 'Use this cover' : 'Choose cover'}
          onPress={() => setChoosingCover(!choosingCover)}
          style={styles.cover}>
          {!choosingCover && <ImageIcon size={size.chevron} color={colors.ink} />}
          <Text type="subhead">{choosingCover ? 'Use this cover' : 'Choose cover'}</Text>
        </PressScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  under: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: screenMargin,
    marginBottom: space.s40,
  },
  cover: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s4,
    minHeight: size.touch,
  },
});
