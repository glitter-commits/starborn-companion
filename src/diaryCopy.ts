import type { AspectFamily } from "./aspects";
import type { BodyName } from "./chart";

type EventBody = Exclude<BodyName, "Moon">;
type Trio = readonly [string, string, string];

/** First-person island days. Three lines for each planet and aspect family. */
export const EVENT_LINES: Record<EventBody, Record<AspectFamily, Trio>> = {
  Sun: {
    easy: [
      "The light was kind, so I took the long path and let the gulls have the short one.",
      "I ate outside. The day agreed with the table.",
      "Sun on the step, and I actually sat down.",
    ],
    hard: [
      "The sun got in my eyes on the ridge and I argued with it the whole way down.",
      "Too bright, too loud, and the path felt steeper than yesterday.",
      "I moved the chair three times. The light kept winning.",
    ],
    conjunct: [
      "I was the weather today. The whole cove noticed.",
      "Everything I did had a spotlight, including the burnt toast.",
      "I walked through the market like the day had my name on it.",
    ],
  },
  Mercury: {
    easy: [
      "Letters practically wrote themselves. I sent two and kept one for the joke.",
      "I sorted the notes and the notes sorted me.",
      "A good conversation happened on the pier. I came home with three facts.",
    ],
    hard: [
      "I lost the sentence halfway and found it in the bread tin.",
      "The list fought back. I won, barely, and the kettle took a side.",
      "Words came out sideways. I pinned a note to the door so tomorrow can start properly.",
    ],
    conjunct: [
      "My head would not sit down, so I wrote until the tide turned.",
      "I talked to the gulls. One of them may have answered.",
      "Every thought arrived at once. I gave them chairs.",
    ],
  },
  Venus: {
    easy: [
      "I moved the candles and, for once, they looked right the first time.",
      "Someone left flowers by the gate. I put them where the light can find them.",
      "The room wanted to be pretty, and I let it.",
    ],
    hard: [
      "The cushions were wrong and then they were wrong in a new way.",
      "I tried to make peace with the curtains. We are not there yet.",
      "Beauty was fussy today. I fed it anyway.",
    ],
    conjunct: [
      "I spent the afternoon making the house a place worth coming into.",
      "Candles, bread, and one perfect corner. That was the work.",
      "I fell a little in love with the room I already live in.",
    ],
  },
  Mars: {
    easy: [
      "I raced the path to the point and the path let me win.",
      "Good work in the arms. I stacked wood like it had insulted me, kindly.",
      "I got the hard bit done before breakfast had an opinion.",
    ],
    hard: [
      "I argued with a seagull and the seagull was not even wrong.",
      "The tools were in a mood. I finished anyway, louder than necessary.",
      "A small fight with the gate latch took the whole morning. The latch lost.",
    ],
    conjunct: [
      "I wanted a hill and I took one.",
      "Energy to spare, so I spent it on the path and not on the neighbours.",
      "I worked until the light changed, and I liked the ache.",
    ],
  },
  Jupiter: {
    easy: [
      "Something on the island is going well. I baked as if I already knew.",
      "A lucky tide brought better shells than I deserved.",
      "The day opened a door. I walked through with flour on my hands.",
    ],
    hard: [
      "Too much of a good idea. I started three and finished the honest one.",
      "The feast was bigger than the table. We ate in shifts.",
      "Optimism got ahead of the recipe. The second loaf told the truth.",
    ],
    conjunct: [
      "A wide, generous day. I left the extra loaf on the wall for whoever is out.",
      "Luck sat down at the table and I set it a plate.",
      "I could see further than usual. I wrote the view down before it left.",
    ],
  },
  Saturn: {
    easy: [
      "Slow work, good work. The step I mended will still be a step in winter.",
      "I kept to the plan and the plan was kind about it.",
      "A serious hour with the ledger, then a serious hour with the soup.",
    ],
    hard: [
      "The heavy bit of the job arrived on time. I did it without a speech.",
      "A door stuck, a nail bent, and I stayed until both behaved.",
      "The day asked for patience. I had just enough.",
    ],
    conjunct: [
      "I put my shoulder to the real task and the real task moved.",
      "No shortcuts. The wall is straighter, and so am I.",
      "I finished the thing I have been circling. It looks like itself now.",
    ],
  },
};

export const MOON_FILLER: Record<string, Trio> = {
  Aries: [
    "A quick day. I started the fire, raced the point, and was home before the fuss.",
    "Sparks in small things. I mended the fast jobs and left the slow ones their dignity.",
    "I was first out and first to laugh. The island can catch up.",
  ],
  Taurus: [
    "A slow, fed day. Bread, a chair, and no reason to stand up.",
    "I stayed with the garden until the soil agreed with me.",
    "Nothing dramatic. The good blanket and I understood each other.",
  ],
  Gemini: [
    "I carried three conversations as far as the pier and dropped none of them.",
    "Notes, rumours, and a letter I may actually send.",
    "The day kept changing its mind. I changed mine with it, cheerfully.",
  ],
  Cancer: [
    "Home weather. Soup, a lamp, and the window watched for everyone.",
    "I tucked the house in and then I tucked myself in.",
    "A close, misty day. I kept the good pot busy.",
  ],
  Leo: [
    "I practised the night-market bow for an audience of gulls.",
    "The day wanted a performance. I gave it a clean one.",
    "I wore the good coat to the shop and the shop survived.",
  ],
  Virgo: [
    "I sorted shells until the odd one had a label of its own.",
    "Lists, jars, and the satisfaction of a drawer that shuts.",
    "A tidy day. I found the thing that was out of place and gave it a home.",
  ],
  Libra: [
    "I set the table for a supper that has not been agreed yet, and it still looked right.",
    "Peace and flowers. I negotiated with both.",
    "The room wanted balance. I moved one candle and the evening settled.",
  ],
  Scorpio: [
    "A low lamp and a good secret. The lighthouse can wait until I am ready.",
    "I kept to myself and the tide kept my confidence.",
    "Quiet work on the locked drawer. I know what is in it. That is enough.",
  ],
  Sagittarius: [
    "I walked further than the errand required. The errand forgave me.",
    "Maps on the table, mud on the boots, and a better question than I left with.",
    "The path itched. I scratched it all the way to the point.",
  ],
  Capricorn: [
    "I got on with the work. The work, rude as it is, got on with me.",
    "A useful day. The clock and I were on the same side.",
    "I did the next solid thing and then the one after that.",
  ],
  Aquarius: [
    "I rewired a lamp that did not ask to be improved. It works stranger now.",
    "A little apart, on purpose, with a theory and a biscuit.",
    "The odd job was the real job. I liked it that way.",
  ],
  Pisces: [
    "Windows open, tide in the room, and a song I almost remembered.",
    "I drifted through the chores and the chores came out dreamier.",
    "A soft day. I wrote down one line of a song before it swam off.",
  ],
};

export const QUIET_STRETCH: Trio = [
  "A quiet stretch: reef walks, two storms, and one very good loaf.",
  "A long ordinary run of days: paths, soup, and the lamp lit on time.",
  "Days folded together: mending, weather, and bread that behaved.",
];

export function eventLine(planet: EventBody, family: AspectFamily, index: number): string {
  const trio = EVENT_LINES[planet][family];
  return trio[index % trio.length] ?? trio[0];
}

export function fillerLine(sign: string, index: number): string {
  const trio = MOON_FILLER[sign] ?? MOON_FILLER.Aries;
  return trio[index % trio.length] ?? trio[0];
}

export function stretchLine(index: number): string {
  return QUIET_STRETCH[index % QUIET_STRETCH.length] ?? QUIET_STRETCH[0];
}

export function allDiaryLines(): string[] {
  const lines: string[] = [...QUIET_STRETCH];
  for (const families of Object.values(EVENT_LINES)) {
    for (const trio of Object.values(families)) lines.push(...trio);
  }
  for (const trio of Object.values(MOON_FILLER)) lines.push(...trio);
  return lines;
}
