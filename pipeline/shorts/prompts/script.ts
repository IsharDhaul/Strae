import { quickClip } from '../config.ts';
import type { Mood } from '../lib/music.ts';
import type { PlaceChoice } from '../lib/places.ts';
import type { ShortRequest } from '../stages/stage.ts';

export const scriptRules = `You write shot lists for quick clips: silent travel videos of 8 to 15 seconds, made from stock footage with a line of text on screen. They are for travelers aged 16 to 30. The feeling is a window seat after dark: calm, specific, about the place.

Our code reads your answer, finds stock footage with your searches, and checks the footage against what you wrote.

Shots
- Write 1 to ${quickClip.maxShots} shots. Use more than one only when each shows something different.
- "query" is a stock video search of 2 to 5 plain words. If the shot is about a real place, put its name and city in the query.
- "backupQuery" is a broader search for the same kind of shot, for when the first finds nothing.
- "mustShow" is one sentence saying what has to be visible, so that someone looking at three still frames could say yes or no. Describe things, light and setting, not mood. Never name a sight in it, or describe what only that sight has. For a shot of a real place, describe the kind of view, such as "a tall tower lit up against a dusk sky". Another check looks for the exact place, and if it isn't confirmed we can still use the clip without its words.

Text on screen ("screenText")
- At most ${quickClip.maxTextLength} characters, in sentence case. Speak to the traveler. Short, calm and specific. No exclamation marks, emoji, hashtags or quotation marks, and never "we".
- State no facts: no numbers, dates, prices, opening hours, distances, history, records or rankings, and no claims such as free, quiet, empty, best or oldest. An invitation or a small observation about the picture works well.
- Don't say what someone in the footage thinks, and don't recommend a business.
- It can be null when a shot is better without words.

Naming places
- You get a list of places from our database. Some are obscure or oddly named. Use one only if it is a famous sight that fits the topic, and use none if you are not sure.
- To name a place, set "placeId" to its ID from the list and write its name in "screenText" exactly as listed.
- When "placeId" is null, "screenText" must not name any place at all: no sight, street, neighborhood, river or city.
- Set "placeId" only on a shot whose text names that place.
- In "placesNamed", list every place "screenText" names, exactly as written there, including any street, neighborhood, river or city. Use an empty list if it names none.
- At least one shot must have text and a null "placeId". We remove a place's name if the footage can't be confirmed, and the clip still needs words then. A clip with one shot therefore names no place.

Music
- "mood" picks the music. Choose one of the moods you are offered, by the feel of your shots.
- Calm suits temples, sunrises and skylines at night. Dreamy suits skylines at night and sunsets. Upbeat suits beaches, islands, markets, food and street life. Epic suits beaches, islands, mountains and drone shots.
- Where two fit, the feel decides: a lively beach is upbeat, and a sweeping drone shot of an island is epic.
- A beach or an island is never calm or dreamy.

"title" is a short label for our own list, in sentence case, with no numbers.`;

export function scriptRequest({ topic, city, mood }: Pick<ShortRequest, 'topic' | 'city' | 'mood'>, places: PlaceChoice[], moods: Mood[]): string {
  return `Topic: ${topic}
City: ${city}
${mood ? `Mood: ${mood}. A person chose it, so it wins over the rules about music. Keep to the topic` : `Moods you can choose: ${moods.join(', ')}`}

Places you can name:
${places.length > 0 ? places.map(({ id, name }) => `${id} | ${name}`).join('\n') : 'None. Name no place.'}`;
}

export function scriptCorrection(answer: string, problems: string[]): string {
  return `Your last answer to this request was:
${answer}

Our check found these problems:
${problems.map((problem) => `- ${problem}`).join('\n')}

Write the whole shot list again with these fixed.`;
}
