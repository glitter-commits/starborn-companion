/** Every word of the "Rant at Ruby" box. The heading, subline and placeholder are the owner's exact lines. */
export const RANT_COPY = {
  title: "Rant at Ruby",
  sub: "Is something cooked? Tell God! (me)",
  placeholder: "Write message here",
  sendLabel: "Send message",
  empty: "Write a few words first.",
  sent: "Sent. Ruby has it.",
  again: "Write another",
  failed: "That didn't send. Your words are still here, so you can try again.",
  busy: "Too many notes at once. Your words are still here. Try again in a minute.",
} as const;

export const RANT_MESSAGE_MAX = 1000;
