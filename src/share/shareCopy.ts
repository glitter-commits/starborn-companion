/** Phase 4B wording. Kind, no guilt, no pressure to share. Checked against BANNED and PHONE_BANNED in tests. */

export const PRIVACY_SENTENCE =
  "Your birth date and time stay on this device. Friends' devices get your companion's chart: planet positions rounded to whole degrees, with Rising and Midheaven as signs only. From that, an astrologer could work out the birth date, but the time only to within a couple of hours.";

export const COPY = {
  title: "Friends",
  intro: "Share a companion's basic card with a small private circle. Sharing is off until you turn it on, one companion at a time.",
  privacyLink: "Privacy: what is shared and what stays here",
  toggle: "Share {name} with friends",
  toggleOn: "Sharing is on for {name}.",
  toggleOff: "Sharing is off for {name}. Nothing about them has left this device.",
  previewTitle: "Share {name} with friends?",
  previewLead: "This will be saved on the Starborn server so friends in your circle can see it:",
  previewName: "Name",
  previewChart: "Chart",
  previewChartNote: "(planets rounded to whole degrees; Rising and Midheaven are signs only)",
  previewPlace: "Birth place",
  previewPlaceNote: "(rounded to the city)",
  previewHatched: "Hatched",
  previewHatchedNote: "(day created in app)",
  previewStays: "Stays on this device only:",
  previewStaysList: "Birth date and birth time, diary, goals, phone Notes, Calendar, Photos, Wallet, StarFeed, call summaries, and the exact birth place you entered.",
  previewNote: "Only this basic card is shared.",
  previewDelete: "You can delete this shared card at any time.",
  previewInvite: "Friends can only see it if they have your circle's invite code.",
  previewTeam: "The Starborn team can also see shared cards, to keep things safe.",
  galleryLabel: "Show in the Starborn gallery.",
  galleryHint: "The Starborn team can see this companion's name, signs and art in a gallery. You can untick it any time.",
  galleryOn: "{name} is in the Starborn gallery.",
  galleryOff: "{name} is not in the Starborn gallery.",
  notNow: "Not now",
  shareIt: "Share {name}",
  shared: "{name}'s card is shared. Save the recovery code below.",
  recoveryTitle: "Recovery code",
  recoveryHint: "Save this somewhere safe. If this browser's data is ever cleared, it still lets you delete {name}'s shared card.",
  recoveryShow: "Show recovery code",
  recoveryCopy: "Copy code",
  recoveryCopied: "Recovery code copied.",
  recoveryDone: "I've saved it",
  stopTitle: "Stop sharing {name}?",
  stopAsk: "Keep the shared card, or delete it from the server?",
  stopDelete: "Delete from the server",
  stopKeep: "Keep the card",
  deleteCard: "Delete shared card",
  deletedCard: "{name}'s shared card is deleted from the server.",
  keptCard: "{name}'s card stays on the server but will not be updated. You can still delete it here.",
  queued: "You're offline, so {name}'s card is hidden here and will be deleted from the server next time the app opens.",
  circlesTitle: "Circles",
  circlesNeedShare: "Turn sharing on for {name} to create or join a circle.",
  createLabel: "New circle name",
  createButton: "Create circle",
  joinLabel: "Invite code",
  joinButton: "Join circle",
  joinPlaceholder: "STAR-XXXX-XXXX",
  inviteCode: "Invite code: {code}",
  inviteHint: "Only people with this code can join. It works until you rotate it.",
  members: "{count} of {max} companions",
  you: "(this companion)",
  creator: "Looks after this circle",
  block: "Block",
  unblock: "Unblock",
  remove: "Remove",
  leave: "Leave circle",
  rotate: "Rotate invite code",
  rotated: "New invite code: {code}. The old code no longer works.",
  handOver: "Hand over circle",
  handOverTo: "Hand over to",
  handedOver: "{name} now looks after {circle}.",
  deleteCircle: "Delete circle",
  deleteCircleAsk: "Delete {circle}? Everyone in it loses the circle. Their shared cards are not deleted.",
  deleteCircleYes: "Delete circle",
  deleteCircleNo: "Keep circle",
  circleDeleted: "{circle} is deleted. Member cards are not touched.",
  left: "{name} left {circle}.",
  removedTitle: "{name} is out of {circle}.",
  removedRotate: "They could make a new card and use the old invite code to rejoin. Rotate the code now so only people you give the new code to can join.",
  removedLater: "Not now",
  blockedTitle: "Blocked on this device",
  blockedNone: "Nobody is blocked.",
  blockedNote: "Blocking only hides a card on this device. Nobody is told.",
  gossipTitle: "Today in the circle",
  deleteAll: "Delete everything I've shared",
  deleteAllAsk: "This deletes every shared card from this device's companions on the server, and their circle memberships. If you look after a circle that still has other members, it is handed to the member who has been in it longest instead of being deleted. A circle is deleted only if you are its only member. Your companions, diaries and phones stay here.",
  deleteAllYes: "Delete everything",
  deleteAllNo: "Keep it",
  deleteAllDone: "Everything you shared is deleted from the server. Your companions stay here.",
  restoreTitle: "Use a recovery code",
  restoreHint: "Paste a recovery code to delete that shared card from the server.",
  restoreButton: "Delete that card",
  restoreBad: "That doesn't look like a recovery code. It starts with SBR1-.",
  restoreDone: "That shared card is deleted from the server.",
  restoreGone: "That card is already gone from the server.",
  close: "Close Friends",
  loading: "Loading the circle…",
  nameBlocked: "That name can't be shared. Try a different name.",
  nameTooLong: "Names can be up to {max} characters.",
  errors: {
    offline: "Sharing isn't available right now. Everything else still works.",
    unavailable: "Sharing isn't available right now. Everything else still works.",
    rate_limit_pepper_missing: "Sharing isn't available right now. Everything else still works.",
    rate_limited: "That was a lot of tries in a minute. Give it a minute, then try again.",
    circle_full: "That circle already has 12 companions, the most a circle can hold.",
    removed: "This companion can't rejoin that circle with that code.",
    not_found: "That code didn't match a circle. Check it and try again.",
    not_member: "That companion isn't in this circle any more.",
    name_not_allowed: "That name can't be shared. Try a different name.",
    invalid_name: "That name can't be shared. Try a different name.",
    bad_token: "This device can't do that for this circle.",
    chart_version_unsupported: "Starborn has updated. Reload the page, then try sharing again.",
    server_error: "Something went wrong on the server. Try again in a moment.",
  } as Record<string, string>,
};

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}

export function errorText(code: string): string {
  return COPY.errors[code] ?? COPY.errors.server_error;
}

/** Every user-facing line, for wording tests. */
export function allShareCopy(): string[] {
  const out: string[] = [PRIVACY_SENTENCE];
  for (const value of Object.values(COPY)) {
    if (typeof value === "string") out.push(value);
    else out.push(...Object.values(value));
  }
  return out;
}
