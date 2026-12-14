/** Every word of the "Report a bug" form. Plain, gentle, no guilt, no emoji. */
export const BUG_COPY = {
  button: "Report a bug",
  title: "Report a bug",
  intro: "Something not working how you expected? Tell us what happened and we'll take a look.",
  messageLabel: "What happened?",
  stepsLabel: "What were you doing?",
  optional: "Optional",
  limitHint: "Up to 2,000 characters.",
  sends: "This sends what you type, plus the app version, the screen you were on, your browser, your screen size and the theme. Birth details, names and diary text are never added. Please leave them out of your words too.",
  privacyLink: "Privacy",
  send: "Send report",
  sending: "Sending",
  cancel: "Cancel",
  close: "Close",
  closeLabel: "Close the bug report form",
  empty: "Tell us what happened first, even a few words helps.",
  thanks: "Thank you. Your report is on its way to us, and it really helps.",
  failed: "That didn't send. Your words are still here, so you can try again in a moment.",
  busy: "A lot of reports came in at once. Your words are still here, so please try again in a minute.",
  notLoaded: "The bug report form did not load. Reload the page and try again.",
} as const;

export const BUG_MESSAGE_MAX = 2000;
export const BUG_STEPS_MAX = 1000;
