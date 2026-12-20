/**
 * The microphone consent state machine (D7). It is pure and has no DOM, so a unit test can prove the
 * one rule that matters: listening never starts before the player has seen the notice and chosen
 * "Allow mic & talk". Browsers without speech recognition go straight to typing with no notice and
 * no mic prompt at all.
 */

export type MicChoice = "ask" | "mic" | "type";
export type MicStage = "notice" | "mic" | "typed";

export type MicState = {
  stage: MicStage;
  /** False when the browser has no SpeechRecognition. Typing is the whole call then. */
  canListen: boolean;
  /** True from the moment listening is allowed to start until it ends. */
  listening: boolean;
  /** The browser said no to the mic. Kept so the call can say something kind and stay in typed mode. */
  denied: boolean;
  /** Why the call is typed-only, for the small hint under the input. */
  reason: "unsupported" | "chosen" | "denied" | null;
};

export type MicEvent =
  | { type: "allow" }
  | { type: "typeInstead" }
  | { type: "showNotice" }
  | { type: "start" }
  | { type: "stop" }
  | { type: "denied" };

export const MIC_NOTICE = {
  title: "Before we use your microphone",
  body:
    "Your microphone listens only while the call is on, and only when you tap Talk. Some browsers and phones, such as Chrome and most Android phones, send what you say to Google's cloud service to turn it into text, and iPhones send it to Apple's. If you'd rather not, choose Type instead. Starborn doesn't record or keep audio. Only a short summary of the call is kept, and only on this device.",
  allow: "Allow mic & talk",
  typeInstead: "Type instead",
} as const;

export const MIC_DENIED = "No problem. The microphone isn't on, so we'll keep the call typed. You can change your mind any time.";
export const MIC_UNSUPPORTED = "This browser can't listen, so type and they'll talk back out loud if your device has a voice.";

export function initialMic(choice: MicChoice, canListen: boolean): MicState {
  if (!canListen) return { stage: "typed", canListen, listening: false, denied: false, reason: "unsupported" };
  if (choice === "type") return { stage: "typed", canListen, listening: false, denied: false, reason: "chosen" };
  if (choice === "mic") return { stage: "mic", canListen, listening: false, denied: false, reason: null };
  return { stage: "notice", canListen, listening: false, denied: false, reason: null };
}

export function canStartMic(state: MicState): boolean {
  return state.canListen && state.stage === "mic" && !state.listening && !state.denied;
}

export function micReduce(state: MicState, event: MicEvent): MicState {
  switch (event.type) {
    case "allow":
      if (!state.canListen) return state;
      return { ...state, stage: "mic", denied: false, reason: null };
    case "typeInstead":
      return { ...state, stage: "typed", listening: false, reason: state.canListen ? "chosen" : "unsupported" };
    case "showNotice":
      // Switching back to the notice always stops listening first.
      if (!state.canListen) return state;
      return { ...state, stage: "notice", listening: false, denied: false, reason: null };
    case "start":
      return canStartMic(state) ? { ...state, listening: true } : state;
    case "stop":
      return { ...state, listening: false };
    case "denied":
      return { ...state, stage: "typed", listening: false, denied: true, reason: "denied" };
  }
}

/** What to remember for next time. "mic" is only ever saved from an explicit tap on Allow. */
export function choiceAfter(event: MicEvent["type"], previous: MicChoice): MicChoice {
  if (event === "allow") return "mic";
  if (event === "typeInstead" || event === "denied") return "type";
  if (event === "showNotice") return "ask";
  return previous;
}
