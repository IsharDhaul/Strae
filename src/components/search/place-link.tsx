import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';

import { nameOf, pageOf } from '@/components/place/subject';
import type { Recent } from '@/components/search/use-recents';
import { PressScale } from '@/components/ui/press-scale';
import type { PageSubject } from '@/lib/shapes';

type PlaceLinkProps = {
  what: PageSubject;
  /** False while a city's region and photo are still on their way. Its page then asks for them itself */
  isComplete?: boolean;
  /** Read aloud by VoiceOver */
  label: string;
  onOpen: (recent: Recent) => void;
  /** One style object. A link can't take a list of them */
  style: ViewStyle;
  /** The picture and the words. Wrap the picture in `Link.AppleZoom` and the page grows out of it */
  children: ReactNode;
};

/** Anything on Search that opens a place page (3.4). */
export function PlaceLink({ what, isComplete = true, label, onOpen, style, children }: PlaceLinkProps) {
  const { href, remember } = pageOf(what);
  return (
    <Link
      asChild
      href={href}
      onPress={() => {
        if (isComplete) remember();
        onOpen({ kind: 'page', id: href.params.place, name: nameOf(what) });
      }}>
      <PressScale accessibilityLabel={label} style={style}>
        {children}
      </PressScale>
    </Link>
  );
}
