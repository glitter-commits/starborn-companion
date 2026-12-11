import { pickIndex } from "../seed";

/** What the call becomes after hang-up: one gentle diary-style line, written on the device from the topics that came up. */

const WITH_TOPICS = [
  "We talked on the phone about {topics}.",
  "A phone call today, mostly about {topics}.",
  "We had a long chat on the phone about {topics}.",
  "Rang up and ended up on {topics}.",
  "A phone chat about {topics}. It was easy.",
] as const;

const NO_TOPICS = [
  "We had a short, easy chat on the phone.",
  "A quick phone call. Nothing heavy, which was lovely.",
  "We just said hello on the phone, and that was plenty.",
] as const;

export function joinTopics(topics: readonly string[]): string {
  const list = topics.slice(0, 3);
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

export function summarizeCall(topics: readonly string[], seed: string): string {
  if (topics.length === 0) return NO_TOPICS[pickIndex(`${seed}|no-topics`, NO_TOPICS.length)] ?? NO_TOPICS[0];
  const template = WITH_TOPICS[pickIndex(`${seed}|topics`, WITH_TOPICS.length)] ?? WITH_TOPICS[0];
  return template.replace("{topics}", joinTopics(topics));
}

export function allSummaryLines(): string[] {
  return [...WITH_TOPICS.map((line) => line.replace("{topics}", "the goal and the sky")), ...NO_TOPICS];
}
