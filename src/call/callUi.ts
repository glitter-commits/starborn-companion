import { withNativeSpeech } from "./nativeSpeech";
import {hasSwearing, maskSwearing} from "../profanity";
import type { VoiceBrief } from "../brief";
import type { NatalChart } from "../chart";
import { awayLineFor } from "../status";
import type { Companion } from "../storage";
import { civilDateInput } from "../time";
import { sigilSvg } from "../wheel";
import { androidVoice, playDeviceVoice } from "./deviceVoice";
import { PILOT_SIGNS } from "../room/pilotPrefs";
import { quickReplies, buildCallContext, cleanUserText, newCallState, openingLine, respond, type CallContext, type CallReply, type CallState } from "./callEngine";
import { blockedCallLanguage } from "./callLanguage";
import { canStartMic, choiceAfter, initialMic, micReduce, MIC_DENIED, MIC_NOTICE, MIC_UNSUPPORTED, type MicEvent, type MicState } from "./callMic";
import { browserSpeechEnv, createRecognizer, listenFailure, speechSupport, type ListenFailure, type Recognizer, type SpeechEnv } from "./callSpeech";
import { browserVoiceDeps, speakLine, stopLine, type VoiceDeps } from "./callVoice";
import { voiceForElement } from "./voiceMap";
import { RESUME_TOPICS, type ResumeTopic, type CallEntry, type CallSettings } from "./callStore";
import { summarizeCall } from "./callSummary";

/**
 * The call screen (lazy chunk). The main bundle only holds the small entry in callEntry.ts, so the
 * engine, the Mercury voices, the speech wrappers and this file load when somebody taps Call.
 */

export type CallSnapshot = { brief: VoiceBrief; natal: NatalChart; interest: string | null };

export type CallHost = {
  companion: Companion;
  snapshot: CallSnapshot;
  now: () => Date;
  settings: CallSettings;
  nextOpening?: () => number;
  previousTopic?: ResumeTopic;
  setSettings: (patch: Partial<CallSettings>) => void;
  record: (entry: CallEntry) => void;
  announce: (text: string) => void;
  /** Where focus goes when the call is over. */
  returnFocus: HTMLElement | null;
  env?: SpeechEnv;
  /** The server voice. Left out when a test passes its own env, so those calls use the browser voice only. */
  voice?: VoiceDeps | null;
};

type Phase = "notice" | "ringing" | "live" | "ended";
type Speaker = "ringing" | "listening" | "thinking" | "speaking" | "idle";

const SPEAKER_LABEL: Record<Speaker, string> = {
  ringing: "connecting",
  listening: "listening",
  thinking: "thinking",
  speaking: "speaking",
  idle: "on the line",
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function mmss(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function openCall(host: CallHost): void {
  const dialogNode = document.querySelector<HTMLDialogElement>("#callDialog");
  const screenNode = document.querySelector<HTMLElement>("#callScreen");
  const dockNode = document.querySelector<HTMLElement>("#callDock");
  const titleNode = document.querySelector<HTMLElement>("#callTitle");
  const closeNode = document.querySelector<HTMLButtonElement>("#callClose");
  if (!dialogNode || !screenNode || !dockNode || !titleNode || !closeNode) return;
  const dialog: HTMLDialogElement = dialogNode;
  const screen: HTMLElement = screenNode;
  const dock: HTMLElement = dockNode;
  const title: HTMLElement = titleNode;
  const closeButton: HTMLButtonElement = closeNode;

  const env = host.env ?? withNativeSpeech(browserSpeechEnv());
  const support = speechSupport(env);
  const device = host.env ? null : androidVoice();
  let stopDevice: (() => void) | undefined;
  const voiceDeps = host.voice !== undefined ? host.voice : host.env ? null : browserVoiceDeps();
  const { companion, snapshot } = host;
  const timeZone = companion.place.tz;
  const date = civilDateInput(host.now(), timeZone);
  const ctx: CallContext = buildCallContext({
    id: companion.id,
    date,
    brief: snapshot.brief,
    mercuryLongitude: snapshot.natal.planets.Mercury.lon,
    interest: snapshot.interest,
  });
  const engine: CallState = newCallState();
  let mic: MicState = initialMic(host.settings.mic, support.listen);
  let settings = host.settings;
  let phase: Phase = mic.stage === "notice" ? "notice" : "ringing";
  let speaker: Speaker = "ringing";
  let userTurns = 0;
  let topic: ResumeTopic | undefined;
  let startedAt = 0;
  let startedIso = "";
  let timerId = 0;
  let ringId = 0;
  let thinkId = 0;
  let finished = false;
  let recognizer: Recognizer | null = null;
  let hint = mic.reason === "unsupported" ? MIC_UNSUPPORTED : "";

  const away = ctx.presence === "away";
  const whereLine = away ? awayLineFor(snapshot.brief.status, companion.name) : `${snapshot.brief.status}.`;

  // ---- static pieces ----
  screen.replaceChildren();
  dock.replaceChildren();
  title.textContent = `Call with ${companion.name}`;

  const top = el("div", "call-top");
  const portrait = el("div", "call-portrait");
  portrait.dataset.speaker = speaker;
  portrait.innerHTML = sigilSvg(snapshot.natal);
  const sign = PILOT_SIGNS[Math.floor(snapshot.natal.planets.Moon.lon / 30)]!;
  const face = el("div", "call-face");
  face.dataset.sign = sign;
  face.setAttribute("aria-hidden", "true");
  const eyes = el("img");
  const blink = el("img", "call-blink");
  eyes.alt = blink.alt = "";
  eyes.onload = () => portrait.replaceChildren(face);
  blink.onload = () => face.classList.add("can-blink");
  face.append(eyes, blink, el("span", "call-mouth"));
  eyes.src = "./art/items/heads/head-" + sign + ".webp";
  blink.src = "./art/items/heads/head-" + sign + "-asleep.webp";
  const name = el("h3", "call-name", companion.name);
  const where = el("p", "call-where", whereLine);
  const vibe = el("p", "hint call-vibe", ctx.voice.label);
  top.append(portrait, name, where, vibe);
  if (snapshot.brief.mercuryRetrograde) top.append(el("p", "retro call-retro", "Mercury retrograde"));
  const stateLine = el("p", "call-state");
  stateLine.id = "callStateLine";
  top.append(stateLine);

  const noticeHost = el("section", "call-notice");
  noticeHost.setAttribute("aria-labelledby", "callNoticeTitle");
  const caption = el("p", "bubble call-caption");
  caption.setAttribute("role", "status");
  caption.hidden = true;
  const transcriptBox = el("section", "call-transcript");
  transcriptBox.setAttribute("aria-label", "Transcript");
  const transcriptToggle = el("button", "call-transcript-toggle", "Transcript ▾");
  transcriptToggle.type = "button";
  transcriptToggle.setAttribute("aria-expanded", "false");
  transcriptToggle.setAttribute("aria-controls", "callLog");
  const log = el("ol", "call-log");
  log.id = "callLog";
  log.setAttribute("role", "log");
  log.setAttribute("aria-label", "Call transcript");
  log.setAttribute("aria-live", "polite");
  transcriptBox.append(transcriptToggle, log);
  const actions = el("div", "call-choices");
  const replay = el("button", "button call-quiet", "Hear again");
  replay.type = "button";
  replay.addEventListener("click", () => playReply(true));
  let latest: CallReply | undefined;
  let playback = 0;
  let voiceHint = "";
  const playbackRow = el("div", "call-playback");
  const nextVoice = el("button", "button call-quiet", "Try another voice");
  nextVoice.type = "button";
  nextVoice.hidden = true;
  nextVoice.addEventListener("click", () => playReply(true, true));
  playbackRow.append(replay, nextVoice);
  screen.append(top, noticeHost, caption, playbackRow, actions, transcriptBox);
  // The drawer open shows every line; closed, the big caption shows only the line being said now.
  const syncCaption = (): void => {
    caption.hidden = !log.hidden || caption.textContent === "";
  };
  transcriptToggle.addEventListener("click", () => {
    log.hidden = !log.hidden;
    transcriptBox.dataset.open = String(!log.hidden);
    transcriptToggle.setAttribute("aria-expanded", String(!log.hidden));
    transcriptToggle.textContent = log.hidden ? "Transcript ▾" : "Transcript ▴";
    syncCaption();
    if (!log.hidden) log.scrollTop = log.scrollHeight;
  });
  log.hidden = true;
  transcriptBox.dataset.open = "false";

  // dock: typed input, talk, voice, end
  const form = el("form", "call-form");
  form.autocomplete = "off";
  const typed = el("input");
  typed.type = "text";
  typed.id = "callInput";
  typed.name = "callInput";
  typed.maxLength = 280;
  typed.placeholder = "Type something to say";
  typed.setAttribute("aria-label", "Type what you want to say");
  const send = el("button", "button primary", "Send");
  send.type = "submit";
  form.append(typed, send);
  // Quick replies: one tap says something, so the call feels like a conversation on a phone keyboard.
  const row = el("div", "call-row");
  const talk = el("button", "button", "Talk");
  talk.type = "button";
  talk.id = "callTalk";
  const micSwitch = el("button", "button call-quiet");
  micSwitch.type = "button";
  micSwitch.id = "callMicSwitch";
  const voiceButton = el("button", "button");
  voiceButton.type = "button";
  voiceButton.id = "callVoice";
  const end = el("button", "button primary call-end", "End call");
  end.type = "button";
  end.id = "callEnd";
  const again = el("button", "button call-quiet", "Hear again");
  again.type = "button";
  again.id = "callAgain";
  row.append(talk, micSwitch, voiceButton, again, end);
  const hintLine = el("p", "hint call-hint");
  hintLine.id = "callHint";
  hintLine.setAttribute("role", "status");
  dock.append(form, row, hintLine);

  // ---- painting ----
  function paintState(): void {
    portrait.dataset.speaker = speaker;
    screen.dataset.phase = phase;
    if (phase === "notice") stateLine.textContent = `Before we connect with ${companion.name}`;
    else if (phase === "ringing") stateLine.textContent = `Calling ${companion.name}…`;
    else if (phase === "ended") stateLine.textContent = "Call ended";
    else stateLine.textContent = `● ${SPEAKER_LABEL[speaker]} · ${mmss(performance.now() - startedAt)}`;
  }

  function paintNotice(): void {
    noticeHost.replaceChildren();
    noticeHost.hidden = phase !== "notice";
    if (phase !== "notice") return;
    const heading = el("h3", "call-notice-title", MIC_NOTICE.title);
    heading.id = "callNoticeTitle";
    const body = el("p", "", MIC_NOTICE.body);
    const buttons = el("div", "call-notice-buttons");
    const allow = el("button", "button primary", MIC_NOTICE.allow);
    allow.type = "button";
    allow.dataset.autofocus = "true";
    allow.addEventListener("click", () => choose({ type: "allow" }));
    const instead = el("button", "button primary", MIC_NOTICE.typeInstead);
    instead.type = "button";
    instead.addEventListener("click", () => choose({ type: "typeInstead" }));
    buttons.append(allow, instead);
    noticeHost.append(heading, body, buttons);
  }

  function paintControls(): void {
    const live = phase === "live" && !hangingUp;
    actions.hidden = !live || mic.listening || speaker === "thinking" || !actions.childElementCount;
    form.hidden = phase === "notice";
    transcriptBox.hidden = phase === "notice";
    typed.disabled = !live;
    send.disabled = !live;
    talk.hidden = !(mic.stage === "mic" && mic.canListen);
    talk.disabled = !live || mic.listening || speaker === "thinking";
    talk.textContent = mic.listening ? "Listening…" : "Talk";
    talk.setAttribute("aria-pressed", String(mic.listening));
    micSwitch.hidden = phase === "notice" || !mic.canListen;
    micSwitch.textContent = mic.stage === "mic" ? "Type only" : "Use the mic";
    voiceButton.hidden = !(device || support.speak || voiceDeps) || phase === "notice";
    again.hidden = voiceButton.hidden || !settings.voice || lastReply === null;
    again.disabled = !live || speaker === "speaking" || speaker === "thinking";
    voiceButton.textContent = settings.voice ? "Voice on" : "Voice off";
    voiceButton.setAttribute("aria-pressed", String(settings.voice));
    end.hidden = phase === "notice";
    playbackRow.hidden = !latest || !live || !settings.voice || mic.listening || speaker === "thinking";
    hintLine.textContent = voiceHint || hint;
    paintState();
  }

  function setSpeaker(next: Speaker): void {
    speaker = next;
    paintControls();
  }

  let typingRow: HTMLLIElement | null = null;
  function showTyping(on: boolean): void {
    typingRow?.remove();
    typingRow = null;
    if (!on) return;
    typingRow = el("li", "call-line call-typing");
    typingRow.dataset.who = "them";
    typingRow.setAttribute("aria-label", `${companion.name} is replying`);
    typingRow.append(el("span", "call-who", companion.name), el("p", "call-bubble call-them call-dots", "• • •"));
    log.append(typingRow);
    log.scrollTop = log.scrollHeight;
  }

  function addLine(who: "them" | "you", text: string): void {
    const item = el("li", "call-line");
    item.dataset.who = who;
    const label = el("span", "call-who", who === "them" ? companion.name : "You");
    const body = el("p", who === "them" ? "call-bubble call-them" : "call-bubble call-you", text);
    item.append(label, body);
    log.append(item);
    log.scrollTop = log.scrollHeight;
    if (who === "them") {
      caption.textContent = text;
      syncCaption();
    }
  }

  let lastReply: CallReply | null = null;
  let hangUpId = 0;
  let hangingUp = false;

  function say(raw: CallReply): void {
    showTyping(false);
    const reply = hasSwearing(raw.text) ? { ...raw, text: maskSwearing(raw.text), spoken: maskSwearing(raw.spoken), line: null } : raw;
    if (Object.hasOwn(RESUME_TOPICS, reply.intent)) topic = reply.intent as ResumeTopic;
    const previous = host.previousTopic;
    const resume = !userTurns && previous && Object.hasOwn(RESUME_TOPICS, previous) ? RESUME_TOPICS[previous] : null;
    const choices = engine.prompt === "rough" ? ["Let’s talk", "Tell me a story"]
      : engine.prompt === "highlight" ? ["Yes please", "No thanks"]
      : engine.prompt === "tired" ? ["The sky", "Goodnight"]
      : engine.prompt || reply.intent === "goodbye" ? []
      : ["sky", "dayStory", "goal", "gossip", "about", "whatDoing", "howAreYou"].includes(reply.intent)
        ? ["Tell me more", reply.intent === "dayStory" ? "How are you?" : "How was your day?"]
        : [resume ?? quickReplies(engine.topics, userTurns)[0] ?? "How are you?", "I had a rough day"];
    actions.replaceChildren();
    for (const label of choices) {
      const button = el("button", "button", label);
      button.type = "button";
      button.addEventListener("click", () => void handleUser(label));
      actions.append(button);
    }
    addLine("them", reply.text);
    latest = reply;
    lastReply = reply;
    playReply(false);
    if (!settings.voice && !window.matchMedia?.("(pointer: coarse)").matches) typed.focus({ preventScroll: true });
    if (reply.hangUp) {
      // Three swears: the Starling has said goodbye, so the line goes quiet and the call ends.
      hangingUp = true;
      paintControls();
      hangUpId = window.setTimeout(finish, reducedMotion() ? 1200 : 3200);
    }
  }

  function stopReply(): void {
    playback++;
    stopDevice?.();
    stopDevice = undefined;
    voiceHint = "";
    stopLine(env);
  }

  function playReply(manual: boolean, next = false): void {
    const reply = latest;
    if (!reply || phase !== "live" || hangingUp) return;
    stopReply();
    if (!settings.voice) return setSpeaker("idle");
    const token = playback;
    const voice = ctx.voice;
    setSpeaker("thinking");
    const start = () => {
      if (token === playback && phase === "live") setSpeaker("speaking");
    };
    const endPlayback = () => {
      if (token === playback && phase === "live") setSpeaker("idle");
    };
    const lineOptions = {
      onStart: start,
      rate: voice.rate, pitch: voice.pitch, muted: false,
      voice: voiceForElement(voice.element), line: reply.line,
      onUnavailable: () => {
        if (token === playback) voiceHint = manual
          ? "Voice playback failed. Check your device’s speech settings or try another browser."
          : "Voice playback failed. Tap Hear again to retry.";
      },
    };
    const browserVoice = (end: () => void): void => {
      speakLine(env, reply.spoken, lineOptions, end, null);
    };
    // The phone's own voice (Android app). It falls back to the browser voice if the engine fails.
    const phoneVoice = (end: () => void): void => {
      if (!device) return browserVoice(end);
      stopDevice = playDeviceVoice(device, reply.spoken, voice.rate, event => {
        if (token !== playback) return;
        nextVoice.hidden = (event.count ?? 0) < 2;
        nextVoice.textContent = "Next voice (" + ((event.index ?? 0) + 1) + "/" + event.count + ")";
        start();
      }, end, () => browserVoice(end), next);
    };
    // Next voice steps through the phone's own voices, so it goes straight to them.
    if (device && next) return phoneVoice(endPlayback);
    // The server voice comes first, also on Hear again. The phone's own voice (or the browser's) is the safety net.
    speakLine(env, reply.spoken, { ...lineOptions, fallback: device ? phoneVoice : undefined }, endPlayback, voiceDeps);
  }

  // ---- mic consent ----
  function choose(event: MicEvent): void {
    mic = micReduce(mic, event);
    const choice = choiceAfter(event.type, settings.mic);
    if (choice !== settings.mic) {
      settings = { ...settings, mic: choice };
      host.setSettings({ mic: choice });
    }
    if (event.type === "denied") hint = MIC_DENIED;
    else if (event.type === "typeInstead") hint = mic.reason === "unsupported" ? MIC_UNSUPPORTED : "";
    else hint = "";
    if (event.type === "showNotice") {
      recognizer?.stop();
      phase = "notice";
      paintNotice();
      paintControls();
      noticeHost.querySelector<HTMLElement>("[data-autofocus]")?.focus();
      return;
    }
    if (phase === "notice") {
      phase = "ringing";
      paintNotice();
      beginRinging();
    } else {
      paintControls();
    }
  }

  function micFailed(kind: ListenFailure): void {
    if (phase !== "live" || !mic.listening) return;
    recognizer = null;
    if (kind === "denied") {
      choose({ type: "denied" });
      hint = "Mic access is blocked. Check microphone permissions, then tap Use the mic.";
    } else {
      mic = micReduce(mic, { type: "stop" });
      hint = {
        none: "I didn’t catch that. Tap Talk and try again.",
        network: "Speech recognition couldn’t connect. Check your connection or type instead.",
        capture: "No microphone available. Check your mic or close other apps using it, then tap Talk.",
        unsupported: "Speech recognition isn’t available here. Try Chrome or your keyboard’s mic.",
        other: "Voice input couldn’t start. Tap Talk to retry or use your keyboard’s mic.",
      }[kind];
    }
    setSpeaker("idle");
  }

  function startTalking(): void {
    if (!canStartMic(mic)) return;
    stopReply();
    mic = micReduce(mic, { type: "start" });
    hint = "";
    const session = createRecognizer(env, {
        onText: (text) => {
          if (session !== recognizer || !mic.listening || phase !== "live") return;
          recognizer = null;
          choose({ type: "stop" });
          void handleUser(text);
        },
        onEnd: () => {
          if (session === recognizer) micFailed("none");
        },
        onFail: (kind) => {
          if (session === recognizer) micFailed(kind);
        },
      });
    recognizer = session;
    if (!session) return micFailed("unsupported");
    try {
      setSpeaker("listening");
      session.start();
      if (mic.listening) host.announce("Listening.");
    } catch (error) {
      micFailed(listenFailure(error instanceof Error ? error.name : ""));
    }
  }

  // ---- the call itself ----
  async function handleUser(raw: string): Promise<void> {
    const text = cleanUserText(raw);
    if (!text || phase !== "live") return;
    hint = "";
    if (mic.listening) {
      const active = recognizer;
      recognizer = null;
      mic = micReduce(mic, { type: "stop" });
      active?.stop();
    }
    window.clearTimeout(thinkId);
    stopReply();
    userTurns += 1;
    addLine("you", blockedCallLanguage(text) || hasSwearing(text) ? "[Filtered]" : text);
    setSpeaker("thinking");
    showTyping(true);
    const reply = respond(ctx, engine, text);
    await new Promise<void>((resolve) => {
      thinkId = window.setTimeout(resolve, reducedMotion() ? 120 : 520);
    });
    if (phase !== "live") return showTyping(false);
    say(reply);
  }

  function beginRinging(): void {
    phase = "ringing";
    setSpeaker("ringing");
    host.announce(`Calling ${companion.name}.`);
    ringId = window.setTimeout(connect, reducedMotion() ? 300 : 1500);
  }

  function connect(): void {
    if (finished) return;
    phase = "live";
    startedAt = performance.now();
    startedIso = host.now().toISOString();
    host.announce(`Connected with ${companion.name}.`);
    timerId = window.setInterval(paintState, 1000);
    paintControls();
    say(openingLine(ctx, engine, host.nextOpening?.() ?? 0));
    if (!window.matchMedia?.("(pointer: coarse)").matches) typed.focus({ preventScroll: true });
  }

  function finish(): void {
    if (finished) return;
    finished = true;
    window.clearTimeout(ringId);
    window.clearTimeout(hangUpId);
    window.clearTimeout(thinkId);
    window.clearInterval(timerId);
    stopReply();
    recognizer?.stop();
    mic = micReduce(mic, { type: "stop" });
    const wasLive = phase === "live";
    phase = "ended";
    if (wasLive && userTurns > 0) {
      const endedIso = host.now().toISOString();
      host.record({
        id: `${companion.id}|${startedIso}`,
        date: civilDateInput(host.now(), timeZone),
        startedAt: startedIso,
        endedAt: endedIso,
        summary: summarizeCall(engine.topics, `${companion.id}|${date}|${startedIso}`),
        turns: userTurns,
        ...(topic ? { topic } : {}),
      });
    }
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else dialog.removeAttribute("open");
    host.announce(`Call with ${companion.name} ended.`);
    host.returnFocus?.focus();
    dialog.removeEventListener("close", finish);
    dialog.removeEventListener("cancel", onCancel);
  }

  function onCancel(event: Event): void {
    event.preventDefault();
    finish();
  }

  // ---- events ----
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = typed.value;
    typed.value = "";
    void handleUser(value);
    typed.focus({ preventScroll: true });
  });
  talk.addEventListener("click", startTalking);
  micSwitch.addEventListener("click", () => choose({ type: mic.stage === "mic" ? "typeInstead" : "showNotice" }));
  voiceButton.addEventListener("click", () => {
    settings = { ...settings, voice: !settings.voice };
    host.setSettings({ voice: settings.voice });
    if (!settings.voice) {
      stopReply();
      if (speaker === "speaking" || (speaker === "thinking" && latest)) setSpeaker("idle");
    } else if (latest && !mic.listening && speaker !== "thinking") playReply(true);
    paintControls();
  });
  again.addEventListener("click", () => {
    if (latest && phase === "live") playReply(true);
  });
  end.addEventListener("click", finish);
  closeButton.onclick = finish;
  dialog.addEventListener("close", finish);
  dialog.addEventListener("cancel", onCancel);

  // ---- open ----
  paintNotice();
  paintControls();
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  if (phase === "notice") noticeHost.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  else beginRinging();
}
