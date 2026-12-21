import type { AspectFamily } from "./aspects";
import type { BodyName } from "./chart";
import { rotatingIndex } from "./seed";
import type { TendKind } from "./tended";

type EventBody = Exclude<BodyName, "Moon">;
/** A family of interchangeable lines. Keep at least NO_REPEAT_DAYS (7) per family so no line repeats inside a 7-day window. */
type Lines = readonly string[];

/** First-person island days. Seven lines for each planet and aspect family. */
export const EVENT_LINES: Record<EventBody, Record<AspectFamily, Lines>> = {
  Sun: {
    easy: [
      "The light was kind, so I took the long path and let the gulls have the short one.",
      "I ate outside. The day agreed with the table.",
      "Sun on the step, and I actually sat down.",
      "I let the morning go on a bit longer than planned, and nobody objected.",
      "Warm stone under my hands and a whole afternoon with no argument in it.",
      "The washing dried in an hour. I took it as a compliment.",
      "I counted three good shadows on the wall and kept all of them.",
    ],
    hard: [
      "The sun got in my eyes on the ridge and I argued with it the whole way down.",
      "Too bright, too loud, and the path felt steeper than yesterday.",
      "I moved the chair three times. The light kept winning.",
      "Glare off the water all day. I wore the hat and still squinted at everything.",
      "The heat made me short with the kettle. The kettle was patient.",
      "I took the long way round to stay out of the light and arrived annoyed anyway.",
      "Every window threw a bright square at me. I moved the table out of spite.",
    ],
    conjunct: [
      "I was the weather today. The whole cove noticed.",
      "Everything I did had a spotlight, including the burnt toast.",
      "I walked through the market like the day had my name on it.",
      "I woke up already in the middle of the day, and the day made room.",
      "Someone said I was glowing. It was only the stove, but I let it stand.",
      "The whole street seemed arranged around where I was standing.",
      "Gold on everything, and I was in the right place for every bit of it.",
    ],
  },
  Mercury: {
    easy: [
      "Letters practically wrote themselves. I sent two and kept one for the joke.",
      "I sorted the notes and the notes sorted me.",
      "A good conversation happened on the pier. I came home with three facts.",
      "I wrote a note, and for once it said exactly what I meant.",
      "Two good answers arrived before I had finished the question.",
      "The pier was full of useful rumours and I only kept the true ones.",
      "Easy talk all day. Even the postman stayed for tea.",
    ],
    hard: [
      "I lost the sentence halfway and found it in the bread tin.",
      "The list fought back. I won, barely, and the kettle took a side.",
      "Words came out sideways. I pinned a note to the door so tomorrow can start properly.",
      "I crossed out the same line four times and then kept the first version.",
      "The letters were all in the wrong envelopes. I forgave the envelopes.",
      "Mixed-up messages all day. I answered what I thought they meant and got lucky twice.",
      "A tangled day for words. I drew a map of the conversation and it still did not help.",
    ],
    conjunct: [
      "My head would not sit down, so I wrote until the tide turned.",
      "I talked to the gulls. One of them may have answered.",
      "Every thought arrived at once. I gave them chairs.",
      "I filled a whole notebook before lunch and could not tell you what was in it.",
      "Every sentence had a second sentence waiting behind it, so I let them queue.",
      "I read three letters at once and answered all of them in my head.",
      "My thoughts moved faster than the tide. I stood very still and let them pass.",
    ],
  },
  Venus: {
    easy: [
      "I moved the candles and, for once, they looked right the first time.",
      "Someone left flowers by the gate. I put them where the light can find them.",
      "The room wanted to be pretty, and I let it.",
      "A good cloth over the table and suddenly the whole room had manners.",
      "I hung one picture straight. The wall has not stopped smiling.",
      "Someone brought pastries, and the plates already matched.",
      "The colours agreed with each other today. I tried not to interfere.",
    ],
    hard: [
      "The cushions were wrong and then they were wrong in a new way.",
      "I tried to make peace with the curtains. We are not there yet.",
      "Beauty was fussy today. I fed it anyway.",
      "I bought the wrong shade of blue and defended it all afternoon.",
      "The vase would not sit where I wanted it, so I moved the window instead.",
      "A pretty thing broke and I sat with the pieces before I tidied.",
      "Nothing matched and I was oddly fond of it all the same.",
    ],
    conjunct: [
      "I spent the afternoon making the house a place worth coming into.",
      "Candles, bread, and one perfect corner. That was the work.",
      "I fell a little in love with the room I already live in.",
      "I stood in the doorway just to look at the room. It looked back kindly.",
      "Everything I touched came out softer than I meant it to.",
      "I arranged flowers for no one and they were the best part of the day.",
      "The whole house felt like a held breath, a good one.",
    ],
  },
  Mars: {
    easy: [
      "I raced the path to the point and the path let me win.",
      "Good work in the arms. I stacked wood like it had insulted me, kindly.",
      "I got the hard bit done before breakfast had an opinion.",
      "Fixed the fence and the roof before the kettle boiled. The kettle took longer.",
      "I ran the whole beach once and laughed at my own footprints.",
      "The heavy crate went up the steps like it wanted to.",
      "I started early, finished clean, and still had hands left over.",
    ],
    hard: [
      "I argued with a seagull and the seagull was not even wrong.",
      "The tools were in a mood. I finished anyway, louder than necessary.",
      "A small fight with the gate latch took the whole morning. The latch lost.",
      "A stubborn knot, a stubborn rope, and the two of us in a draw.",
      "I pushed at a door that was marked pull, loudly, for a while.",
      "Every tool I wanted was in the other shed. I told the shed what I thought.",
      "Too much push for a small job. The job rolled its eyes and gave way.",
    ],
    conjunct: [
      "I wanted a hill and I took one.",
      "Energy to spare, so I spent it on the path and not on the neighbours.",
      "I worked until the light changed, and I liked the ache.",
      "I felt like a lit match all day and aimed it carefully.",
      "I took the stairs two at a time, then the hill three at a time.",
      "My arms wanted work, so I found it. The woodpile is now a monument.",
      "Pure drive today. I started six things and the second was actually finished.",
    ],
  },
  Jupiter: {
    easy: [
      "Something on the island is going well. I baked as if I already knew.",
      "A lucky tide brought better shells than I deserved.",
      "The day opened a door. I walked through with flour on my hands.",
      "The bread rose twice what it should. I decided that was a blessing.",
      "A neighbour handed me an extra jar of jam and a very good story.",
      "Good news came in on the afternoon boat, and I read it twice.",
      "The whole market felt generous. I overpaid for a pear and was glad.",
    ],
    hard: [
      "Too much of a good idea. I started three and finished the honest one.",
      "The feast was bigger than the table. We ate in shifts.",
      "Optimism got ahead of the recipe. The second loaf told the truth.",
      "I said yes to everything at the pier and then had to find the hours.",
      "The party was too big for the room, and the room took it personally.",
      "I packed for three days and was out for one. The bag has opinions.",
      "Big plans again. I wrote the list and then wrote a shorter one underneath.",
    ],
    conjunct: [
      "A wide, generous day. I left the extra loaf on the wall for whoever is out.",
      "Luck sat down at the table and I set it a plate.",
      "I could see further than usual. I wrote the view down before it left.",
      "Everything felt a size larger than usual, including me. The doorway coped.",
      "The sea looked like a promise today, and I walked down to read the small print.",
      "I laughed out loud at the chickens and felt rich.",
      "A wide-open day. I set out to get one thing and came home with five.",
    ],
  },
  Saturn: {
    easy: [
      "Slow work, good work. The step I mended will still be a step in winter.",
      "I kept to the plan and the plan was kind about it.",
      "A serious hour with the ledger, then a serious hour with the soup.",
      "I swept the same step I sweep every day, and today it felt like a ceremony.",
      "The ledger balanced on the first try. I did a small, private dance.",
      "I trimmed the lamp wick and the whole house looked more serious and kinder.",
      "A well-kept day: the hinges oiled, the shelves squared, the evening quiet.",
    ],
    hard: [
      "The heavy bit of the job arrived on time. I did it without a speech.",
      "A door stuck, a nail bent, and I stayed until both behaved.",
      "The day asked for patience. I had just enough.",
      "A long grey list and I only got to the middle of it. The middle will do.",
      "The old wall needed more than I had. I did what I could and wrote the rest down.",
      "Everything took longer than the clock allowed. I let the clock be wrong.",
      "A heavy coat of a day. I carried it, then hung it up properly.",
    ],
    conjunct: [
      "I put my shoulder to the real task and the real task moved.",
      "No shortcuts. The wall is straighter, and so am I.",
      "I finished the thing I have been circling. It looks like itself now.",
      "I stood in the workshop and decided what I am actually building. It took all day.",
      "The edges of the job were clear for once, and I walked every one of them.",
      "Quiet, steady, deliberate. The kind of day that becomes a foundation.",
      "I made one promise and wrote it where I would see it. The rest of the day went around it.",
    ],
  },
};

export const MOON_FILLER: Record<string, Lines> = {
  Aries: [
    "A quick day. I started the fire, raced the point, and was home before the fuss.",
    "Sparks in small things. I mended the fast jobs and left the slow ones their dignity.",
    "I was first out and first to laugh. The island can catch up.",
    "I woke up ready and the day had to hurry to keep up.",
    "A spark, a splash of cold water, and breakfast eaten standing.",
    "I started a race with the wind and called it a draw.",
    "Short fuse and long legs. I used the legs.",
  ],
  Taurus: [
    "A slow, fed day. Bread, a chair, and no reason to stand up.",
    "I stayed with the garden until the soil agreed with me.",
    "Nothing dramatic. The good blanket and I understood each other.",
    "Soft bread, warm light, and a chair that remembered me.",
    "I sat with the tea until it went cold, then made more on purpose.",
    "The garden asked for nothing and I gave it exactly that.",
    "I walked slowly and the island kept pace.",
  ],
  Gemini: [
    "I carried three conversations as far as the pier and dropped none of them.",
    "Notes, rumours, and a letter I may actually send.",
    "The day kept changing its mind. I changed mine with it, cheerfully.",
    "Four small errands and a long chat in the middle of each.",
    "I wrote two letters and started a third to myself.",
    "I learned something small and wonderful from a gull and a postman.",
    "The day had a lot of doors. I opened most of them.",
  ],
  Cancer: [
    "Home weather. Soup, a lamp, and the window watched for everyone.",
    "I tucked the house in and then I tucked myself in.",
    "A close, misty day. I kept the good pot busy.",
    "I put the lamp on early and the house put its arms around me.",
    "I made soup for one and somehow there was enough for three.",
    "A tender, curtains-closed kind of day, and I did not argue with it.",
    "I checked the windows twice, then sat down and let them keep themselves.",
  ],
  Leo: [
    "I practised the night-market bow for an audience of gulls.",
    "The day wanted a performance. I gave it a clean one.",
    "I wore the good coat to the shop and the shop survived.",
    "I took the long way past the market so someone might notice my hat.",
    "A grand little day: bright shirt, big laugh, a dramatic exit from the bakery.",
    "I told the story of the storm again, with a better ending.",
    "I stood in the middle of the square and the square turned out to be listening.",
  ],
  Virgo: [
    "I sorted shells until the odd one had a label of its own.",
    "Lists, jars, and the satisfaction of a drawer that shuts.",
    "A tidy day. I found the thing that was out of place and gave it a home.",
    "I rearranged the spice shelf alphabetically and then by mood.",
    "Fixed the loose hinge, trimmed the lamp, and oiled the squeaky gate.",
    "A small, careful day. Everything has a place and today I found them all.",
    "I wrote the whole day down in a tidy hand, then tidied the hand.",
  ],
  Libra: [
    "I set the table for a supper that has not been agreed yet, and it still looked right.",
    "Peace and flowers. I negotiated with both.",
    "The room wanted balance. I moved one candle and the evening settled.",
    "I hung the picture crooked, then straight, then crooked on purpose. It was better.",
    "Tea for two, set out in case anyone dropped by. Someone nearly did.",
    "I picked the pretty route, and it was the right one.",
    "Two options, two good arguments, and a coin I did not need to toss.",
  ],
  Scorpio: [
    "A low lamp and a good secret. The lighthouse can wait until I am ready.",
    "I kept to myself and the tide kept my confidence.",
    "Quiet work on the locked drawer. I know what is in it. That is enough.",
    "I kept the curtains drawn and the thoughts deep. It was fruitful.",
    "A secret stayed a secret, and I liked how that felt.",
    "I watched the tide pull back and understood something I will not say aloud.",
    "Low light, strong tea, and one thing I finally let go of.",
  ],
  Sagittarius: [
    "I walked further than the errand required. The errand forgave me.",
    "Maps on the table, mud on the boots, and a better question than I left with.",
    "The path itched. I scratched it all the way to the point.",
    "I packed for a trip I did not take, just to see how it felt.",
    "Followed the cliff path to see what was past the next bend. A lot, it turns out.",
    "A big laugh, a long stride, and a map I did not really need.",
    "I asked a stranger for directions and got a story instead. It was better.",
  ],
  Capricorn: [
    "I got on with the work. The work, rude as it is, got on with me.",
    "A useful day. The clock and I were on the same side.",
    "I did the next solid thing and then the one after that.",
    "I cleared the whole to-do list by lunch and made another for pleasure.",
    "A day of good boots and steady hands. Nothing flashy, everything finished.",
    "I put a ladder against the problem and went up one rung at a time.",
    "The work was plain and the plain was fine.",
  ],
  Aquarius: [
    "I rewired a lamp that did not ask to be improved. It works stranger now.",
    "A little apart, on purpose, with a theory and a biscuit.",
    "The odd job was the real job. I liked it that way.",
    "I invented a better way to hang the washing and nobody asked, so I explained it twice.",
    "A day for odd ideas and strange biscuits. Both turned out fine.",
    "I stood on the roof to see the island from the outside, and it behaved.",
    "I sat in the quiet corner of the pier and watched everyone else be certain.",
  ],
  Pisces: [
    "Windows open, tide in the room, and a song I almost remembered.",
    "I drifted through the chores and the chores came out dreamier.",
    "A soft day. I wrote down one line of a song before it swam off.",
    "The mist came in and I let it take the edges off the list.",
    "I forgot why I went to the shop, but the walk was lovely.",
    "I hummed all afternoon and cannot say what the song was.",
    "A watercolour day. I sat with the window and let it bleed.",
  ],
};

export const QUIET_STRETCH: Lines = [
  "A quiet stretch: reef walks, two storms, and one very good loaf.",
  "A long ordinary run of days: paths, soup, and the lamp lit on time.",
  "Days folded together: mending, weather, and bread that behaved.",
  "A soft run of days: tide tables, warm tea, and the lamp always lit.",
  "One long, easy week of small mending and slow evenings.",
  "Ordinary days, stitched together: bread, weather, and a clean doorstep.",
  "A gentle stretch. Rain on Tuesday, sun on the rest, and the shelves in order.",
  "If I pressed this week between two pages, I wonder what colour it would leave.",
];

export function eventLine(planet: EventBody, family: AspectFamily, ownerId: string, date: string): string {
  const lines = EVENT_LINES[planet][family];
  return lines[rotatingIndex(`${ownerId}|event|${planet}|${family}`, date, lines.length)] ?? lines[0] ?? "";
}

export function fillerLine(sign: string, ownerId: string, date: string): string {
  const key = MOON_FILLER[sign] ? sign : "Aries";
  const lines = MOON_FILLER[key] ?? [];
  return lines[rotatingIndex(`${ownerId}|filler|${key}`, date, lines.length)] ?? lines[0] ?? "";
}

export function stretchLine(ownerId: string, date: string): string {
  return QUIET_STRETCH[rotatingIndex(`${ownerId}|stretch`, date, QUIET_STRETCH.length)] ?? QUIET_STRETCH[0] ?? "";
}

/** One short note when the sky pushed the goal along. Seven wordings, rotated like the diary lines. */
export const GOAL_NOTES: Lines = [
  "A little further along the goal.",
  "The goal moved a step closer today.",
  "Some small progress on the goal.",
  "The goal got a bit of attention and it shows.",
  "One more careful nudge toward the goal.",
  "The goal is a touch nearer than it was.",
  "A good day's work for the goal.",
  "It’s starting to look like the thing in my head.",
  "Hold it up to the light. See the difference?",
];

export function goalNoteLine(ownerId: string, date: string): string {
  return GOAL_NOTES[rotatingIndex(`${ownerId}|goalnote`, date, GOAL_NOTES.length)] ?? GOAL_NOTES[0] ?? "";
}

/** Their thank-you when you did an island chore that day (src/tended.ts). At least three per chore, rotated by date. */
const TEND_NOTES: Record<TendKind, readonly [string, ...string[]]> = {
  water: ["You watered my garden today. I saw.", "Someone filled the can at the well for me. The beds looked happier.", "The soil was dark and damp when I checked. That was you.", "The beds got their share of water today. Thank you for tending them."],
  stoke: ["You lit the camp fire. I sat by it a while.", "The fire on the mountain was going when I got there. Thank you.", "Somebody stoked the embers for me. Warm all the way down.", "The camp smelled faintly of woodsmoke after you lit the fire."],
  crack: ["You opened the ember crack. I keep turning the find over in my hands.", "A new crystal from the crater, thanks to you.", "You checked the crack in the rock. It was worth it."],
  sell: ["You sold some of our goods at Pearl's stall. The jar is a little heavier.", "Pearl said you stopped by the stall. Business is good.", "A few more star-shards in the jar, thanks to your trip to the market."],
  fish: ["You went fishing off the jetty for me. I could smell the sea on everything.", "A catch from Cherry Cove! I've already given it a name.", "You cast a line at the cove. Patient of you.", "I wonder which ripples you watched at the jetty today."],
  shell: ["You found a shell at the cove. It's on the windowsill now.", "Sand in the shell means you found it today. I like that.", "A tide-pool shell, still cold. Thank you for looking."],
};

export function tendLine(kind: TendKind, ownerId: string, date: string): string {
  const lines = TEND_NOTES[kind] ?? TEND_NOTES.water;
  return lines[rotatingIndex(`${ownerId}|tend|${kind}`, date, lines.length)] ?? lines[0];
}

export function allDiaryLines(): string[] {
  const lines: string[] = [...QUIET_STRETCH, ...GOAL_NOTES, ...Object.values(TEND_NOTES).flat()];
  for (const families of Object.values(EVENT_LINES)) {
    for (const trio of Object.values(families)) lines.push(...trio);
  }
  for (const trio of Object.values(MOON_FILLER)) lines.push(...trio);
  return lines;
}
