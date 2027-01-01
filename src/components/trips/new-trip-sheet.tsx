// New trip (mock 4.14). It starts from nothing, a clip, a city, a saved place or a draft, and the way in only
// decides what is filled in. A field opens in place: Where and Starting from become a search, and When
// becomes the calendar's month. Dates that are already over make a past trip instead of one to plan.

import { CaretDown } from 'phosphor-react-native/src/icons/CaretDown';
import { CaretLeft } from 'phosphor-react-native/src/icons/CaretLeft';
import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import { Sparkle } from 'phosphor-react-native/src/icons/Sparkle';
import { uuid } from 'expo';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Share, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tooNearHome } from '@/components/onboarding/words';
import { askToPlan } from '@/components/reveal/ask-planning';
import { Avatars } from '@/components/trips/avatars';
import { IconButton } from '@/components/trips/icon-button';
import { MonthGrid } from '@/components/trips/month-grid';
import { field, month as monthSizes, sheetTop, years } from '@/components/trips/sizes';
import { toDataError, whatHappened } from '@/components/trips/use-load';
import { cityOf, counted, datesWithYear, likedLine, monthAfter, monthName, monthOf, monthTitle, nameOf, whoLine } from '@/components/trips/words';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { RowList } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { disabledOpacity, radius, sheet, size, space } from '@/constants/layout';
import { getAccount } from '@/lib/data/account';
import { getClip } from '@/lib/data/feed';
import { addPastTrips } from '@/lib/data/globe';
import { getPageSubject, search } from '@/lib/data/search';
import { createInvite, createTrip, getLikedClipCount, getTrip, getWantToGo, updateTrip } from '@/lib/data/trips';
import { daysOf, isAlreadyOver, today } from '@/lib/dates';
import { getHomes } from '@/lib/home';
import { homesAt, isNearAny } from '@/lib/homes';
import { myId } from '@/lib/request';
import type { City, Day, NewTrip, Person, StartsFrom, Trip, TripDates, WantToGo } from '@/lib/shapes';

/**
 * Where "Build the plan" goes: the new trip. Until the planner exists (C8) there is no plan to show,
 * and the trip says so once (`asked`), so the button never passes for one that worked.
 */
export const tripAfterBuild = (tripId: string) =>
  ({ pathname: '/trips/[trip]', params: { trip: tripId, asked: 'plan' } }) as const;

export const startKinds = ['nothing', 'clip', 'city', 'want-to-go', 'draft'] as const;
/** `id` is the clip, the city, the Want to go entry or the trip. */
export type Start = { from: (typeof startKinds)[number]; id: string };

type NewTripSheetProps = {
  /** Null keeps it closed */
  start: Start | null;
  onClose: () => void;
  /** The sheet has left the screen */
  onClosed?: () => void;
  /** `opensTrip` after "Build the plan". A trip that is already over is a past trip, with a past trip's ID. */
  onSaved: (tripId: string, opensTrip: boolean) => void;
};

export function NewTripSheet({ start, onClose, onClosed, onSaved }: NewTripSheetProps) {
  // Kept while the sheet slides away, so it doesn't empty on the way out.
  const [shown, setShown] = useState(start);
  if (start && (start.from !== shown?.from || start.id !== shown.id)) setShown(start);

  return (
    <Sheet visible={start !== null} title="New trip" edgeToEdge onClose={onClose} onClosed={onClosed}>
      {shown && <NewTripForm key={`${shown.from} ${shown.id}`} start={shown} onSaved={onSaved} />}
    </Sheet>
  );
}

type OpenField = 'where' | 'when' | 'from' | null;

type Filled = {
  city: City | null;
  dates: TripDates | null;
  startsFrom: StartsFrom;
  startedFrom: NewTrip['startedFrom'];
  /** Set when a trip with no dates was opened, which this then changes instead of making another */
  draft: Trip | null;
};

const blank: Filled = { city: null, dates: null, startsFrom: { kind: 'home' }, startedFrom: null, draft: null };

async function fillFrom({ from, id }: Start): Promise<Filled> {
  switch (from) {
    case 'nothing':
      return blank;
    case 'clip': {
      const { city } = await getClip(id);
      return { ...blank, city, startedFrom: { kind: 'clip', clipId: id } };
    }
    case 'city': {
      const what = await getPageSubject('city', id);
      return what.kind === 'city' ? { ...blank, city: what.city } : blank;
    }
    case 'want-to-go': {
      const entry = (await getWantToGo()).find((saved) => saved.id === id);
      // Taken off the list since. The rest of the form still works.
      return entry ? { ...blank, ...startAt(entry) } : blank;
    }
    case 'draft': {
      const draft = await getTrip(id);
      return { ...blank, city: draft.destination, startsFrom: draft.startsFrom, draft };
    }
  }
}

const startAt = (entry: WantToGo) => ({
  city: cityOf(entry.what),
  startedFrom: { kind: 'want-to-go' as const, wantToGoId: entry.id },
});

function NewTripForm({ start, onSaved }: { start: Start; onSaved: NewTripSheetProps['onSaved'] }) {
  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const [filled, setFilled] = useState<Filled | null>(start.from === 'nothing' ? blank : null);
  const [me, setMe] = useState<Person | null>(null);
  const [open, setOpen] = useState<OpenField>(start.from === 'nothing' ? 'where' : null);
  const [working, setWorking] = useState<'build' | 'empty' | 'past' | 'invite' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** The same for every try, so trying again after a lost connection doesn't make a second trip */
  const [newId] = useState(() => uuid.v4());

  useEffect(() => {
    let isCurrent = true;
    if (start.from !== 'nothing') {
      fillFrom(start).then(
        (next) => {
          if (!isCurrent) return;
          setFilled(next);
          if (!next.city) setOpen('where');
        },
        (error: unknown) => {
          if (!isCurrent) return;
          setProblem(whatHappened(toDataError(error), 'You can still fill this in by hand.'));
          // A draft that didn't load must not turn into a second trip.
          if (start.from !== 'draft') setFilled(blank);
        },
      );
    }
    getAccount().then(
      (account) => {
        if (isCurrent) setMe(account);
      },
      // Only the circle with initials is missing then.
      (error: unknown) => console.error(error),
    );
    return () => {
      isCurrent = false;
    };
    // The parent gives this a new key for every new start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (changes: Partial<Filled>) => {
    setFilled((before) => before && { ...before, ...changes });
    setProblem(null);
    setOpen(null);
  };

  const save = async (kind: 'build' | 'empty') => {
    if (!filled?.city) return;
    setWorking(kind);
    setProblem(null);
    try {
      // The first plan asks what may be shared (4.15). "Not now" leaves the form as it was.
      if (kind === 'build' && !(await askToPlan())) {
        setWorking(null);
        return;
      }
      const { city, dates, startsFrom, startedFrom, draft } = filled;
      const from = startsFrom.kind === 'home' ? startsFrom : { kind: 'city' as const, cityId: startsFrom.city.id };
      const trip = draft
        ? // Only what changed: the dates are not everyone's to change.
          await updateTrip(draft.id, {
            ...(dates && { dates }),
            ...(startsFrom !== draft.startsFrom && { startsFrom: from }),
          })
        : await createTrip({ id: newId, name: null, cityId: city.id, dates, startsFrom: from, budget: null, startedFrom });
      onSaved(trip.id, kind === 'build');
    } catch (error) {
      const failure = toDataError(error);
      setProblem(
        failure.reason === 'not-allowed' && filled.draft
          ? 'Only the person who started this trip, or someone they chose, can change its dates.'
          : whatHappened(failure, 'What you filled in is still here, so you can try again.'),
      );
      setWorking(null);
    }
  };

  /** Only the city, the month and the number of days are sent, as for any past trip (PRD rule 16). */
  const savePast = async (pastCity: City, { startsOn, endsOn }: TripDates) => {
    setWorking('past');
    setProblem(null);
    try {
      const month = monthOf(startsOn);
      const homes = await getHomes(await myId());
      if (homes && isNearAny(homesAt(homes, month), pastCity)) {
        setProblem(tooNearHome(pastCity.name));
        setWorking(null);
        return;
      }
      const [trip] = await addPastTrips([
        {
          name: pastCity.name,
          addedFrom: 'by-hand',
          month,
          stops: [{ cityId: pastCity.id, days: daysOf(startsOn, endsOn).length }],
        },
      ]);
      onSaved(trip.id, false);
    } catch (error) {
      const failure = toDataError(error);
      setProblem(
        whatHappened(
          failure,
          // Nothing tells the server that a second try is the same trip.
          failure.reason === 'offline'
            ? 'Look under “Where you’ve been” on Trips before you try again, in case it was saved.'
            : 'What you filled in is still here, so you can try again.',
        ),
      );
      setWorking(null);
    }
  };

  const invite = async (tripId: string) => {
    setWorking('invite');
    setProblem(null);
    try {
      const { url } = await createInvite(tripId);
      await Share.share({ message: url });
    } catch (error) {
      setProblem(whatHappened(toDataError(error), 'No invite was sent.'));
    }
    setWorking(null);
  };

  // From the top of the sheet's content to where its own bottom padding starts.
  const minHeight =
    height - Math.max(top, space.s20) - sheetTop - sheet.paddingTop - sheet.close - space.s12 - sheet.paddingBottom;
  const { city = null, dates = null, startsFrom = blank.startsFrom, draft = null } = filled ?? {};
  const people = draft?.members ?? (me ? [me] : []);
  // A trip with friends or ideas already in it stays one to plan, so its dates can't be over.
  const past = !draft && dates && isAlreadyOver(dates.endsOn) ? dates : null;
  const shows = (name: OpenField) => open === null || open === name;

  return (
    <View style={{ minHeight }}>
      <View style={styles.fields}>
        {shows('where') &&
          (open === 'where' ? (
            <CityField label="Where" onPick={change} />
          ) : (
            <Field
              label="Where"
              value={city?.name ?? null}
              // A trip can't move to another city once it exists.
              onPress={filled && !draft ? () => setOpen('where') : undefined}
            />
          ))}
        {shows('when') && (
          <Field
            label="When"
            value={dates && datesWithYear(dates.startsOn, dates.endsOn)}
            empty="No dates yet"
            onPress={filled ? () => setOpen(open === 'when' ? null : 'when') : undefined}>
            {open === 'when' && <DatePicker dates={dates} canBePast={!draft} onPick={(next) => change({ dates: next })} />}
          </Field>
        )}
        {shows('from') &&
          !past &&
          (open === 'from' ? (
            <CityField label="Starting from" isStart onPick={(picked) => change({ startsFrom: picked.startsFrom })} />
          ) : (
            <Field
              label="Starting from"
              value={startsFrom.kind === 'home' ? 'Home' : startsFrom.city.name}
              onPress={filled ? () => setOpen('from') : undefined}
            />
          ))}
        {open === null && past && (
          <Text type="footnote" color="ink3" style={styles.note}>
            {`This trip is over, so it goes straight to the places you’ve been. Strae keeps ${monthTitle(monthOf(past.startsOn))} and ${counted(daysOf(past.startsOn, past.endsOn).length, 'day')}, not the exact dates.`}
          </Text>
        )}
        {open === null && !past && (
          <>
            <Who
              people={people}
              onInvite={draft && people.length > 0 ? () => void invite(draft.id) : undefined}
              isWorking={working === 'invite'}
            />
            {city && <LikedClips key={city.id} city={city} />}
          </>
        )}
        {problem !== null && (
          <Text type="footnote" color="red" accessibilityRole="alert" style={styles.note}>
            {problem}
          </Text>
        )}
      </View>
      {open === null && past && (
        <View style={styles.buttons}>
          <Button
            label="Add past trip"
            disabled={!city}
            working={working === 'past'}
            onPress={() => {
              if (city) void savePast(city, past);
            }}
          />
        </View>
      )}
      {open === null && !past && (
        <View style={styles.buttons}>
          <IconButton
            kind="primary"
            label="Build the plan"
            icon={<Sparkle size={size.iconSmall} color={colors.bg} weight="fill" />}
            disabled={!city || working === 'empty'}
            working={working === 'build'}
            onPress={() => void save('build')}
          />
          <Button
            kind="text"
            label="Start empty"
            disabled={!city || working === 'build'}
            working={working === 'empty'}
            onPress={() => void save('empty')}
          />
        </View>
      )}
    </View>
  );
}

type FieldProps = {
  label: string;
  value: string | null;
  /** Shown in grey while there is no value */
  empty?: string;
  onPress?: () => void;
  children?: ReactNode;
};

function Field({ label, value, empty = ' ', onPress, children }: FieldProps) {
  const words = (
    <>
      <Text type="footnote" color="ink3">
        {label}
      </Text>
      <Text color={value === null ? 'ink3' : 'ink'} numberOfLines={1} style={field.value}>
        {value ?? empty}
      </Text>
    </>
  );
  return (
    <View style={styles.field}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${value ?? 'not set'}`}
          onPress={onPress}
          style={styles.words}>
          {words}
        </Pressable>
      ) : (
        <View style={styles.words}>{words}</View>
      )}
      {children}
    </View>
  );
}

/** Search waits for a pause, so it asks once per word and not once per letter. */
const TYPING_PAUSE_MS = 250;
/** How many answers fit above the keyboard. */
const MOST_RESULTS = 5;

type CityFieldProps = { label: string } & (
  | { isStart?: false; onPick: (picked: Pick<Filled, 'city' | 'startedFrom'>) => void }
  /** Where the trip starts from, which can also be home */
  | { isStart: true; onPick: (picked: Pick<Filled, 'startsFrom'>) => void }
);

type Choice = { key: string; name: string; detail: string; pick: () => void };

/** A field being filled in: your saved places first, then whatever matches as you type. */
export function CityField(props: CityFieldProps) {
  const [text, setText] = useState('');
  const [saved, setSaved] = useState<WantToGo[]>([]);
  const [found, setFound] = useState<{ text: string; cities: City[] } | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const wanted = text.trim();

  useEffect(() => {
    let isCurrent = true;
    getWantToGo().then(
      (entries) => {
        if (isCurrent) setSaved(entries);
      },
      () => {
        if (isCurrent) setHasFailed(true);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    if (wanted === '') return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      search(wanted).then(
        ({ places }) => {
          if (!isCurrent) return;
          setHasFailed(false);
          setFound({ text: wanted, cities: places.flatMap(({ what }) => (what.kind === 'city' ? [what.city] : [])) });
        },
        () => {
          if (isCurrent) setHasFailed(true);
        },
      );
    }, TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [wanted]);

  const pickCity = (city: City) =>
    props.isStart
      ? props.onPick({ startsFrom: { kind: 'city', city } })
      : props.onPick({ city, startedFrom: null });

  let choices: Choice[];
  if (wanted !== '') {
    choices = (found?.cities ?? []).map((city) => ({
      key: String(city.id),
      name: city.name,
      detail: city.region && city.region !== city.name ? `${city.region}, ${city.country}` : city.country,
      pick: () => pickCity(city),
    }));
  } else if (props.isStart) {
    choices = [
      { key: 'home', name: 'Home', detail: 'Only a word. Strae never learns where', pick: () => props.onPick({ startsFrom: { kind: 'home' } }) },
    ];
  } else {
    choices = saved.map((entry) => ({
      key: entry.id,
      name: nameOf(entry.what),
      detail: entry.what.kind === 'city' ? entry.what.city.country : entry.what.place.city.name,
      pick: () => props.onPick(startAt(entry)),
    }));
  }
  const isMissing = wanted !== '' && found?.text === wanted && found.cities.length === 0;

  return (
    <View>
      <View style={[styles.field, styles.words]}>
        <Text type="footnote" color="ink3">
          {props.label}
        </Text>
        <TextInput
          accessibilityLabel={props.label}
          autoCorrect={false}
          // Opened by a tap on the field, except on a new trip, where the sheet is still rising.
          autoFocus={props.isStart}
          onChangeText={setText}
          placeholder="Search a city"
          placeholderTextColor={colors.ink3}
          returnKeyType="search"
          selectionColor={colors.tide}
          style={[field.value, styles.input]}
          value={text}
        />
      </View>
      {wanted === '' && !props.isStart && saved.length > 0 && (
        <Text type="footnote" color="ink3" style={styles.note}>
          Want to go
        </Text>
      )}
      <RowList>
        {choices.slice(0, MOST_RESULTS).map(({ key, name, detail, pick }) => (
          <PressScale key={key} accessibilityLabel={`${name}, ${detail}`} onPress={pick} style={styles.result}>
            <Text numberOfLines={1} style={styles.resultName}>
              {name}
            </Text>
            <Text type="subhead" color="ink2" numberOfLines={1}>
              {detail}
            </Text>
          </PressScale>
        ))}
      </RowList>
      {(isMissing || hasFailed) && (
        <Text type="footnote" color={hasFailed ? 'red' : 'ink3'} style={styles.note}>
          {hasFailed ? 'That didn’t load. Check your connection and type again.' : `No city called ${wanted}.`}
        </Text>
      )}
    </View>
  );
}

type DatePickerProps = {
  dates: TripDates | null;
  onPick: (dates: TripDates | null) => void;
  /** Lets a trip that already happened be picked. Off, the days before today are dimmed. */
  canBePast?: boolean;
};

/** First tap leaves, second tap comes back. A day before the first starts again. The year opens a list of years. */
export function DatePicker({ dates, onPick, canBePast = false }: DatePickerProps) {
  const now = today();
  const [month, setMonth] = useState(monthOf(dates?.startsOn ?? now));
  const [leaves, setLeaves] = useState<Day | null>(null);
  const [isPickingYear, setIsPickingYear] = useState(false);

  const press = (day: Day) => {
    if (leaves === null || day < leaves) setLeaves(day);
    else onPick({ startsOn: leaves, endsOn: day });
  };
  const pickYear = (year: number) => {
    const next = `${year}-${month.slice(5)}`;
    setMonth(!canBePast && next < monthOf(now) ? monthOf(now) : next);
    setIsPickingYear(false);
  };
  const chosen = leaves ? { startsOn: leaves, endsOn: leaves } : dates;
  const canGoBack = canBePast || month > monthOf(now);
  const year = month.slice(0, 4);

  return (
    <View style={styles.picker}>
      <View style={styles.monthBar}>
        <Text type="title3" accessibilityLiveRegion="polite" accessibilityLabel={monthTitle(month)}>
          {monthName(month)}
        </Text>
        <PressScale
          accessibilityLabel={`Year, ${year}`}
          aria-expanded={isPickingYear}
          onPress={() => setIsPickingYear(!isPickingYear)}
          style={styles.yearButton}>
          <Text type="title3">{year}</Text>
          <CaretDown size={size.iconSmall} color={colors.ink} weight="bold" />
        </PressScale>
        <View style={styles.monthSpace} />
        {!isPickingYear && (
          <>
            <PressScale
              accessibilityLabel="Month before"
              disabled={!canGoBack}
              onPress={() => setMonth(monthAfter(month, -1))}
              style={[styles.arrow, !canGoBack && styles.dimmed]}>
              <CaretLeft size={size.iconSmall} color={colors.ink} weight="bold" />
            </PressScale>
            <PressScale
              accessibilityLabel="Month after"
              onPress={() => setMonth(monthAfter(month, 1))}
              style={styles.arrow}>
              <CaretRight size={size.iconSmall} color={colors.ink} weight="bold" />
            </PressScale>
          </>
        )}
      </View>
      {isPickingYear ? (
        <YearList chosen={Number(year)} canBePast={canBePast} onPick={pickYear} />
      ) : (
        <MonthGrid
          month={month}
          ranges={chosen ? [chosen] : []}
          firstDay={canBePast ? undefined : now}
          onPressDay={press}
        />
      )}
      <Text type="footnote" color="ink3" style={styles.note}>
        {isPickingYear ? 'Pick a year.' : leaves ? 'Now the day you come back.' : 'Tap the day you leave.'}
      </Text>
      <Button kind="text" label="No dates yet" onPress={() => onPick(null)} />
    </View>
  );
}

type YearListProps = { chosen: number; canBePast: boolean; onPick: (year: number) => void };

/** Newest first. Anything older is still there with the arrows. */
function YearList({ chosen, canBePast, onPick }: YearListProps) {
  const thisYear = Number(today().slice(0, 4));
  const last = thisYear + years.ahead;
  const count = years.ahead + 1 + (canBePast ? years.back : 0);
  return (
    <View style={styles.years}>
      {Array.from({ length: count }, (_, index) => last - index).map((year) => (
        <Pressable
          key={year}
          accessibilityRole="button"
          accessibilityLabel={String(year)}
          aria-selected={year === chosen}
          onPress={() => onPick(year)}
          style={[styles.year, year === chosen && styles.chosenYear]}>
          <Text type={year === chosen ? 'headline' : 'body'} color={year === chosen ? 'bg' : 'ink'}>
            {year}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function Who({ people, onInvite, isWorking }: { people: Person[]; onInvite?: () => void; isWorking: boolean }) {
  const line = whoLine(Math.max(people.length, 1));
  const content = (
    <>
      <Text type="footnote" color="ink3">
        Who
      </Text>
      <View style={styles.people}>
        <Avatars people={people} size="large" />
        <Text type="subhead" color="ink2" style={styles.resultName}>
          {onInvite ? line : 'Just you. Invite friends once it’s started'}
        </Text>
      </View>
    </>
  );
  if (!onInvite) return <View style={[styles.field, styles.words]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Who, ${line}`}
      aria-busy={isWorking}
      disabled={isWorking}
      onPress={onInvite}
      style={[styles.field, styles.words]}>
      {content}
    </Pressable>
  );
}

/** Only your own likes. Nobody else's are counted before they have joined. */
function LikedClips({ city }: { city: City }) {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let isCurrent = true;
    getLikedClipCount(city.id).then(
      (next) => {
        if (isCurrent) setCount(next);
      },
      // The line is a hint. Without the number there is nothing true to say.
      (error: unknown) => console.error(error),
    );
    return () => {
      isCurrent = false;
    };
  }, [city.id]);

  if (count === null) return null;
  return (
    <Text type="footnote" color="ink3" style={styles.note}>
      {likedLine(count, city)}
    </Text>
  );
}

const styles = StyleSheet.create({
  fields: {
    flex: 1,
    marginTop: -space.s8,
  },
  field: {
    borderBottomWidth: size.hairline,
    borderBottomColor: colors.line,
  },
  words: {
    paddingVertical: field.padding,
  },
  input: {
    padding: 0,
    color: colors.ink,
    // The caret is the sign of focus here, so the browser's own ring goes.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: field.result,
  },
  resultName: {
    flex: 1,
  },
  note: {
    marginTop: space.s16,
  },
  picker: {
    paddingBottom: space.s12,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  monthSpace: {
    flex: 1,
  },
  yearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s4,
    minHeight: size.touch,
    paddingHorizontal: space.s8,
  },
  years: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  year: {
    width: `${100 / years.perRow}%`,
    height: monthSizes.day,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
  },
  chosenYear: {
    backgroundColor: colors.ink,
  },
  dimmed: {
    opacity: disabledOpacity,
  },
  arrow: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  people: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    marginTop: space.s4,
  },
  buttons: {
    gap: space.s8,
  },
});
