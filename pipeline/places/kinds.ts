// Which Overture categories are worth a traveler's time, and what we call them.
// Anything not listed here (dentists, banks, car parks) is never imported.
// "nightlife" matters most: under-18 accounts must not see it (PRD rule 14), so when a
// category could be either, it goes there. A new nightlife category stays hidden under 18 in trips too,
// until `private.is_bar_or_club` in the database names it as a bar or club.

export const kinds = {
  food: ['restaurant', 'casual_eatery', 'food_court', 'food_truck_stand', 'food_and_drink'],
  cafe: ['coffee_shop', 'cafe', 'smoothie_juice_bar', 'non_alcoholic_beverage_venue'],
  nightlife: [
    'bar',
    'lounge',
    'dance_club',
    'nightlife_venue',
    'casino',
    'brewery',
    'winery',
    'distillery',
    'alcoholic_beverage_venue',
  ],
  sight: [
    'historic_site',
    'monument',
    'memorial_site',
    'castle',
    'fort',
    'lighthouse',
    'religious_landmark',
    'sculpture_statue',
    'street_art',
    'bridge',
    'pier',
    'amusement_attraction',
  ],
  worship: [
    'place_of_worship',
    'christian_place_of_worship',
    'jewish_place_of_worship',
    'buddhist_place_of_worship',
    'muslim_place_of_worship',
    'hindu_place_of_worship',
  ],
  culture: ['museum', 'art_gallery', 'cultural_center', 'science_attraction', 'planetarium'],
  show: ['music_venue', 'theatre_venue', 'performing_arts_venue', 'comedy_club', 'movie_theater', 'stadium_arena'],
  outdoors: [
    'park',
    'national_park',
    'nature_reserve',
    'garden',
    'beach',
    'mountain',
    'lake',
    'river',
    'waterfall',
    'forest',
    'island',
    'recreational_trail_or_path',
  ],
  fun: ['amusement_park', 'aquarium', 'zoo', 'animal_attraction', 'arcade', 'skating_rink'],
  shopping: ['market', 'farmers_market', 'shopping_mall', 'department_store', 'second_hand_store', 'books_music_and_video_store'],
} as const satisfies Record<string, readonly string[]>;

export type Kind = keyof typeof kinds;

const kindByCategory = new Map<string, Kind>(
  Object.entries(kinds).flatMap(([kind, categories]) => categories.map((category) => [category, kind as Kind])),
);

export const categories = [...kindByCategory.keys()];

export function kindOf(category: string): Kind | undefined {
  return kindByCategory.get(category);
}
