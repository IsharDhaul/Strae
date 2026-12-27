// A full-screen feed: swipe up for the next clip. Used for For You, Following and one creator's clips.
// It owns the sheets, because a sheet belongs to the clip it was opened from.

import { router, useIsFocused, useScrollToTop } from 'expo-router';
import { EyeSlash } from 'phosphor-react-native/src/icons/EyeSlash';
import { Flag } from 'phosphor-react-native/src/icons/Flag';
import { Info } from 'phosphor-react-native/src/icons/Info';
import { LinkSimple } from 'phosphor-react-native/src/icons/LinkSimple';
import { User } from 'phosphor-react-native/src/icons/User';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, StyleSheet, View } from 'react-native';

import { follow, like, useClipChanges, withChanges } from '@/components/clip/clip-changes';
import { ClipPage, type ClipActions } from '@/components/clip/clip-page';
import { ClipSheet, SheetNote, SheetRow, SheetRows } from '@/components/clip/clip-sheet';
import { FeedEmpty, FeedFailed, FeedLoading } from '@/components/clip/feed-states';
import { lightTap, successTap } from '@/components/clip/haptics';
import { PlacesList } from '@/components/clip/places-list';
import { reportReasons } from '@/components/clip/report-reasons';
import { copyLink, shareLink } from '@/components/clip/share';
import { StraeCredits } from '@/components/clip/strae-badge';
import type { ToastMessage } from '@/components/clip/toast';
import { TripsList } from '@/components/clip/trips-list';
import { failureWords } from '@/components/clip/words';
import { pageOf } from '@/components/place/subject';
import { NewTripSheet } from '@/components/trips/new-trip-sheet';
import { colors } from '@/constants/colors';
import { size } from '@/constants/layout';
import { report } from '@/lib/data/account';
import { flagWrongPlace, getClip, getClipLink, getFeed, markNotInterested, recordWatches } from '@/lib/data/feed';
import { addPlaces } from '@/lib/data/trips';
import type { Clip, FeedSource, Page, ReportReason, TripSummary, WatchEvent } from '@/lib/shapes';

type SheetKind = 'trips' | 'places' | 'more' | 'report' | 'credits';
type OpenSheet = { kind: SheetKind; clip: Clip };

/** Watches are sent a few at a time, and whatever is left when someone leaves the feed. */
const WATCHES_PER_SEND = 5;

/** iOS drops a sheet that opens in the same moment another one goes, and never tries again. */
const SHEET_GAP_MS = 100;

type ClipFeedProps = {
  /** Keep the same object between renders: a new one reads the feed again */
  source: FeedSource;
  /** False while another feed on the same screen is in front */
  isShown?: boolean;
  /** Opens on this clip */
  startClipId?: string;
  bottomSpace: number;
  showToast: (message: ToastMessage) => void;
  /** For Following with nobody in it */
  onForYou?: () => void;
};

export function ClipFeed({ source, isShown = true, startClipId, bottomSpace, showToast, onForYou }: ClipFeedProps) {
  const list = useRef<FlatList<Clip>>(null);
  const [height, setHeight] = useState(0);
  const [clips, setClips] = useState<Clip[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [tries, setTries] = useState(0);
  const [index, setIndex] = useState(0);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const afterSheet = useRef<(() => void) | null>(null);
  // New trip opens over the clip, so closing it leaves you where you were.
  const [newTripClipId, setNewTripClipId] = useState<string | null>(null);
  const afterNewTrip = useRef<(() => void) | null>(null);
  const loadingMore = useRef(false);
  const watches = useRef<WatchEvent[]>([]);
  const changes = useClipChanges();
  const isFocused = useIsFocused();
  const isAppActive = useAppActive();
  const isOnScreen = isShown && isFocused;
  useScrollToTop(list);

  useEffect(() => {
    let isCurrent = true;
    readFirstPage(source, startClipId).then(
      (page) => {
        if (!isCurrent) return;
        const start = page.items.findIndex((clip) => clip.id === startClipId);
        setClips(page.items);
        setCursor(page.nextCursor);
        setIndex(Math.max(start, 0));
      },
      (failure: unknown) => isCurrent && setError(failure),
    );
    return () => {
      isCurrent = false;
    };
  }, [source, startClipId, tries]);

  const sendWatches = useCallback(() => {
    const waiting = watches.current;
    if (waiting.length === 0) return;
    watches.current = [];
    // Losing a few watches costs the user nothing, so it is only noted.
    recordWatches(waiting).catch((failure: unknown) => console.warn('Watches were not sent', failure));
  }, []);

  useEffect(() => {
    if (!isOnScreen || !isAppActive) return;
    return sendWatches;
  }, [isOnScreen, isAppActive, sendWatches]);

  const actions = useMemo((): ClipActions => {
    const open = (kind: SheetKind) => (clip: Clip) => {
      setSheet({ kind, clip });
      setSheetVisible(true);
    };
    return {
      onLike: (clip, isLiked) => {
        if (isLiked) lightTap();
        if (clip.isLiked === isLiked) return;
        like(clip.id, isLiked).catch((failure: unknown) =>
          showToast({ text: failureWords(failure, 'like clips', isLiked ? 'Your like didn’t save.' : 'It is still liked.') }),
        );
      },
      onFollow: ({ author }) => {
        if (author.kind !== 'person') return;
        follow(author.person.id, true).catch((failure: unknown) =>
          showToast({ text: failureWords(failure, 'follow people', `You’re not following @${author.person.username} yet.`) }),
        );
      },
      onShare: (clip) => void shareLink(getClipLink(clip.id, 'share'), showToast),
      onPlaces: open('places'),
      onMore: open('more'),
      onAddToTrip: open('trips'),
      onCredits: open('credits'),
      onWatched: (watch) => {
        watches.current.push(watch);
        if (watches.current.length >= WATCHES_PER_SEND) sendWatches();
      },
    };
  }, [sendWatches, showToast]);

  if (error) {
    return (
      <FeedFailed
        error={error}
        onRetry={() => {
          setError(null);
          setTries(tries + 1);
        }}
      />
    );
  }
  if (!clips) return <FeedLoading bottomSpace={bottomSpace} />;
  if (clips.length === 0) return <FeedEmpty isFollowing={source.kind === 'following'} onForYou={onForYou} />;

  const loadMore = async () => {
    if (cursor === null || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const page = await getFeed(source, cursor);
      setClips((before) => {
        const known = new Set(before?.map((clip) => clip.id));
        return [...(before ?? []), ...page.items.filter((clip) => !known.has(clip.id))];
      });
      setCursor(page.nextCursor);
    } catch (failure) {
      showToast({ text: failureWords(failure, 'see more clips', 'More clips didn’t load.') });
    } finally {
      loadingMore.current = false;
    }
  };

  /** iOS can't open one thing while another is leaving, so the next step waits for the sheet to go. */
  const closeThen = (next: () => void) => {
    afterSheet.current = next;
    setSheetVisible(false);
  };

  const onSheetClosed = () => {
    setSheet(null);
    const next = afterSheet.current;
    afterSheet.current = null;
    next?.();
  };

  const addToTrip = async (clip: Clip, trip: TripSummary) => {
    try {
      const change = await addPlaces(trip.id, clip.places.map(({ place }) => place.id), clip.id);
      if (change.kind === 'done') {
        showToast({ text: `Added to ${trip.name}`, worked: true, action: view('/trips/[trip]', trip.id) });
      } else if (change.votes.length === 0) {
        showToast({ text: `Already in ${trip.name}`, action: view('/trips/[trip]/chat', trip.id) });
      } else {
        successTap();
        showToast({ text: `Vote started in ${trip.name}`, worked: true, action: view('/trips/[trip]/chat', trip.id) });
      }
    } catch (failure) {
      showToast({ text: failureWords(failure, 'add to a trip', `Nothing was added to ${trip.name}.`) });
    }
  };

  const hide = async (clip: Clip) => {
    const at = clips.findIndex(({ id }) => id === clip.id);
    setClips(clips.filter(({ id }) => id !== clip.id));
    setIndex(Math.max(0, Math.min(index, clips.length - 2)));
    try {
      await markNotInterested(clip.id);
    } catch (failure) {
      setClips((now) => now && [...now.slice(0, at), clip, ...now.slice(at)]);
      showToast({ text: failureWords(failure, 'hide clips', 'The clip wasn’t hidden.') });
    }
  };

  const send = async (clip: Clip, reason: ReportReason) => {
    try {
      await report({ kind: 'clip', clipId: clip.id }, reason, null);
      // With one place there is no doubt which one is wrong.
      if (reason === 'wrong-place' && clip.places.length === 1) await flagWrongPlace(clip.id, clip.places[0].place.id);
      showToast({ text: 'Thanks. Your report was sent', worked: true });
    } catch (failure) {
      showToast({ text: failureWords(failure, 'report a clip', 'Your report wasn’t sent.') });
    }
  };

  return (
    <View style={styles.feed} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      {height > 0 && (
        <FlatList
          ref={list}
          data={clips}
          extraData={[index, isOnScreen, isAppActive, changes, height, newTripClipId]}
          keyExtractor={(clip) => clip.id}
          renderItem={({ item, index: at }) => (
            <ClipPage
              clip={withChanges(item, changes)}
              height={height}
              bottomSpace={bottomSpace}
              // A feed behind another one lets its players go.
              isNear={isShown && Math.abs(at - index) <= 1}
              isCurrent={isShown && at === index}
              isPaused={!isFocused || !isAppActive || newTripClipId !== null}
              actions={actions}
            />
          )}
          getItemLayout={(_, at) => ({ length: height, offset: height * at, index: at })}
          initialScrollIndex={index}
          initialNumToRender={1}
          windowSize={3}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          scrollEventThrottle={16}
          onScroll={({ nativeEvent }) => {
            const at = Math.round(nativeEvent.contentOffset.y / height);
            setIndex(Math.max(0, Math.min(at, clips.length - 1)));
          }}
          onEndReachedThreshold={2}
          onEndReached={() => void loadMore()}
        />
      )}

      {sheet && (
        <ClipSheet
          visible={sheetVisible}
          title={titleOf(sheet)}
          closeButton={sheet.kind === 'report' || sheet.kind === 'credits'}
          onClose={() => setSheetVisible(false)}
          onClosed={onSheetClosed}>
          {sheet.kind === 'trips' && (
            <TripsList
              clip={sheet.clip}
              onPick={(trip) => closeThen(() => void addToTrip(sheet.clip, trip))}
              onNewTrip={() =>
                closeThen(() => setTimeout(() => setNewTripClipId(sheet.clip.id), SHEET_GAP_MS))
              }
            />
          )}
          {sheet.kind === 'places' && (
            <PlacesList
              clip={sheet.clip}
              onOpen={(place) => {
                const { href, remember } = pageOf({ kind: 'place', place });
                remember();
                closeThen(() => router.push(href));
              }}
            />
          )}
          {sheet.kind === 'more' && (
            <MoreMenu
              clip={sheet.clip}
              onHide={() => closeThen(() => void hide(sheet.clip))}
              onCopy={() => closeThen(() => void copyLink(getClipLink(sheet.clip.id, 'copy'), showToast))}
              onCredits={() => closeThen(() => actions.onCredits(sheet.clip))}
              onCreator={(creator) =>
                closeThen(() => router.push({ pathname: '/creator/[creator]', params: { creator } }))
              }
              onReport={() =>
                closeThen(() => {
                  setSheet({ kind: 'report', clip: sheet.clip });
                  setSheetVisible(true);
                })
              }
            />
          )}
          {sheet.kind === 'report' && (
            <View>
              <SheetRows>
                {reportReasons.map(({ reason, label }) => (
                  <SheetRow
                    key={reason}
                    title={label}
                    chevron
                    onPress={() => closeThen(() => void send(sheet.clip, reason))}
                  />
                ))}
              </SheetRows>
              <SheetNote>Reports are private. The creator is not told who sent one.</SheetNote>
            </View>
          )}
          {sheet.kind === 'credits' && sheet.clip.author.kind === 'strae' && (
            <StraeCredits credits={sheet.clip.author.credits} />
          )}
        </ClipSheet>
      )}

      <NewTripSheet
        start={newTripClipId === null ? null : { from: 'clip', id: newTripClipId }}
        onClose={() => setNewTripClipId(null)}
        onClosed={() => {
          const next = afterNewTrip.current;
          afterNewTrip.current = null;
          next?.();
        }}
        onSaved={(tripId, opensTrip) => {
          afterNewTrip.current = () => {
            router.navigate('/trips');
            if (opensTrip) router.push({ pathname: '/trips/[trip]', params: { trip: tripId } });
          };
          setNewTripClipId(null);
        }}
      />
    </View>
  );
}

type MoreMenuProps = {
  clip: Clip;
  onHide: () => void;
  onCopy: () => void;
  onCredits: () => void;
  onCreator: (personId: string) => void;
  onReport: () => void;
};

function MoreMenu({ clip: { author }, onHide, onCopy, onCredits, onCreator, onReport }: MoreMenuProps) {
  const icon = { size: size.icon, color: colors.ink };
  return (
    <View style={styles.menu}>
      <SheetRows inset>
        <SheetRow title="Not interested" leading={<EyeSlash {...icon} />} onPress={onHide} />
        <SheetRow title="Copy link" leading={<LinkSimple {...icon} />} onPress={onCopy} />
        {author.kind === 'person' ? (
          <SheetRow
            title={`About @${author.person.username}`}
            leading={<User {...icon} />}
            onPress={() => onCreator(author.person.id)}
          />
        ) : (
          <SheetRow title="About this short" leading={<Info {...icon} />} onPress={onCredits} />
        )}
      </SheetRows>
      <SheetRows inset>
        <SheetRow title="Report" destructive leading={<Flag {...icon} color={colors.red} />} onPress={onReport} />
      </SheetRows>
    </View>
  );
}

/** A long feed may not reach the clip it opens on in its first page. Then that clip goes in front. */
async function readFirstPage(source: FeedSource, startClipId: string | undefined): Promise<Page<Clip>> {
  const page = await getFeed(source);
  if (startClipId === undefined || page.items.some((clip) => clip.id === startClipId)) return page;
  return { ...page, items: [await getClip(startClipId), ...page.items] };
}

function titleOf({ kind, clip }: OpenSheet): string | undefined {
  switch (kind) {
    case 'trips':
      return 'Add to a trip';
    case 'places':
      return clip.places.length === 1 ? '1 place in this clip' : `${clip.places.length} places in this clip`;
    case 'report':
      return 'What’s wrong with it?';
    case 'credits':
      return 'From Strae';
    case 'more':
      return undefined;
  }
}

function view(pathname: '/trips/[trip]' | '/trips/[trip]/chat', trip: string) {
  return { label: 'View', onPress: () => router.push({ pathname, params: { trip } }) };
}

function useAppActive(): boolean {
  const [state, setState] = useState(AppState.currentState);
  useEffect(() => {
    const listener = AppState.addEventListener('change', setState);
    return () => listener.remove();
  }, []);
  // The state isn't known for a moment at launch, and then the app is open.
  return state !== 'background' && state !== 'inactive';
}

const styles = StyleSheet.create({
  feed: {
    flex: 1,
    overflow: 'hidden',
  },
  menu: {
    gap: size.stackGap,
  },
});
