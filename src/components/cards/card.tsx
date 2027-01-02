// One story card at any size on screen. It is always laid out at its own size, a third of its
// pixels, and scaled to fit, so the picture that is saved is the same at every screen width.

import type { ComponentRef, Ref } from 'react';
import { View } from 'react-native';

import type { CardNumber, CityOrPlace } from '@/lib/shapes';

import { BoardingPass } from './boarding-pass';
import { ContactSheet } from './contact-sheet';
import type { CardsData, InviteFacts, TripFacts } from './data';
import type { Design, TripDesign } from './designs';
import { GlobeCard } from './globe-card';
import { InFour } from './in-four';
import { InviteTag } from './invite-tag';
import { PlaceCard } from './place-card';
import { Receipt } from './receipt';
import { link, story } from './sizes';
import { TitleCard } from './title-card';

/** The view a picture is taken of. */
export type ShotView = ComponentRef<typeof View>;

/** What a card is about. The style of a finished trip's card is chosen after. */
export type Subject =
  | { kind: 'trip'; facts: TripFacts }
  | { kind: 'invite'; facts: InviteFacts }
  | { kind: 'globe'; globe: CardsData['globe'] }
  | { kind: 'place'; what: CityOrPlace };

export type CardProps = {
  subject: Subject;
  /** Only read for a finished trip */
  design: Design;
  /** The numbers that print, already narrowed to what is ticked and known */
  shown: CardNumber[];
  showsStartingCity: boolean;
  /** The person's own name. No one else's is ever on a card */
  name: string;
  /** How wide it is on screen */
  width: number;
  radius?: number;
  /** The view a picture is taken of */
  shotRef?: Ref<ShotView>;
  /** False while it is off screen, so the globe rests */
  active?: boolean;
};

export const shapeOf = (design: Design) => (design === 'place' ? link : story);

export function Card({ subject, design, shown, showsStartingCity, name, width, radius = 0, shotRef, active = true }: CardProps) {
  const shape = shapeOf(subject.kind === 'place' ? 'place' : design);
  const scale = width / shape.width;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Your story card"
      style={{ width, height: shape.height * scale, borderRadius: radius, overflow: 'hidden' }}>
      <View style={{ ...shape, transformOrigin: 'top left', transform: [{ scale }] }}>
        {/* Never folded into its parent, or there would be no view to take the picture of. */}
        <View ref={shotRef} collapsable={false} style={shape}>
          <Drawing subject={subject} design={design} shown={shown} showsStartingCity={showsStartingCity} name={name} active={active} />
        </View>
      </View>
    </View>
  );
}

type DrawingProps = Pick<CardProps, 'subject' | 'design' | 'shown' | 'showsStartingCity' | 'name'> & { active: boolean };

function Drawing({ subject, design, shown, showsStartingCity, name, active }: DrawingProps) {
  switch (subject.kind) {
    case 'invite':
      return <InviteTag facts={subject.facts} shown={shown} />;
    case 'globe':
      return <GlobeCard globe={subject.globe} shown={shown} name={name} active={active} />;
    case 'place':
      return <PlaceCard what={subject.what} name={name} />;
    case 'trip':
      switch (design as TripDesign) {
        case 'receipt':
          return <Receipt facts={subject.facts} shown={shown} showsStartingCity={showsStartingCity} />;
        case 'in-four':
          return <InFour facts={subject.facts} shown={shown} />;
        case 'title-card':
          return <TitleCard facts={subject.facts} shown={shown} name={name} />;
        case 'contact-sheet':
          return <ContactSheet facts={subject.facts} shown={shown} />;
        default:
          return <BoardingPass facts={subject.facts} shown={shown} showsStartingCity={showsStartingCity} name={name} />;
      }
  }
}
