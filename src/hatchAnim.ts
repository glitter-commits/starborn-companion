import "./hatchAnim.css";
import { sfxCheer } from "./sfx";

/** How long the whole hatch plays before it fades away on its own (ms). */
export const HATCH_ANIM_MS = 3200;
/** When the shell bursts open inside the animation (ms). Matches hatchAnim.css. */
export const HATCH_BURST_MS = 1500;

const SPARKS = 14;

/** The overlay markup: the hatchery egg, its crack line, two shell halves, a ring of sparks and the reveal line. */
export function hatchMarkup(name: string, sign: string): string {
  const safe = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const sparks = Array.from({ length: SPARKS }, (_, i) => {
    const angle = (360 / SPARKS) * i;
    const reach = 90 + (i % 3) * 24;
    return `<span class="ha-spark" style="--a:${angle}deg;--r:${reach}px;--d:${(i % 4) * 40}ms"></span>`;
  }).join("");
  const line = sign ? `${safe(name)} is hatched!<small>A ${safe(sign)} Sun</small>` : `${safe(name)} is hatched!`;
  return `
    <div class="ha-stage">
      <div class="ha-glow"></div>
      <div class="ha-sparks">${sparks}</div>
      <svg class="ha-egg" viewBox="0 0 200 200">
        <defs>
          <radialGradient id="haEggGlow" cx="40%" cy="35%">
            <stop offset="0" stop-color="var(--egg-core)"/>
            <stop offset="1" stop-color="var(--egg-edge)"/>
          </radialGradient>
          <clipPath id="haTop"><path d="M0 0 H200 V100 L174 100 L164 92 L154 100 L144 92 L134 100 L124 92 L114 100 L104 92 L94 100 L84 92 L74 100 L64 92 L54 100 L26 100 L0 100 Z"/></clipPath>
          <clipPath id="haBottom"><path d="M0 200 H200 V100 L174 100 L164 92 L154 100 L144 92 L134 100 L124 92 L114 100 L104 92 L94 100 L84 92 L74 100 L64 92 L54 100 L26 100 L0 100 Z"/></clipPath>
        </defs>
        <g class="ha-shell ha-top" clip-path="url(#haTop)">
          <ellipse cx="100" cy="108" rx="48" ry="62" fill="url(#haEggGlow)" stroke="var(--gold)" stroke-width="1.5"/>
        </g>
        <g class="ha-shell ha-bottom" clip-path="url(#haBottom)">
          <ellipse cx="100" cy="108" rx="48" ry="62" fill="url(#haEggGlow)" stroke="var(--gold)" stroke-width="1.5"/>
        </g>
        <path class="ha-crack" d="M54 100 L64 92 L74 100 L84 92 L94 100 L104 92 L114 100 L124 92 L134 100 L144 92" fill="none" stroke="var(--gold)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/>
        <path class="ha-star" d="M100 88 L103.5 96.5 L112 100 L103.5 103.5 L100 112 L96.5 103.5 L88 100 L96.5 96.5 Z" fill="var(--gold)"/>
      </svg>
      <p class="ha-line">${line}</p>
      <p class="ha-skip">Tap to skip</p>
    </div>`;
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Plays the hatch over the page: the egg wobbles, cracks, bursts into stars and shows the new name.
 * The new Starling is already drawn underneath, so skipping (tap, click or any key) just fades it away.
 * Skipped entirely for reduced motion. Resolves once the overlay is gone.
 */
export function playHatch(name: string, sign = ""): Promise<void> {
  if (reducedMotion() || typeof document === "undefined") return Promise.resolve();
  document.querySelector(".hatch-anim")?.remove();
  const overlay = document.createElement("div");
  overlay.className = "hatch-anim";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = hatchMarkup(name, sign);
  document.body.append(overlay);

  return new Promise((resolve) => {
    let done = false;
    const chime = window.setTimeout(() => sfxCheer(), HATCH_BURST_MS);
    const finish = (): void => {
      if (done) return;
      done = true;
      window.clearTimeout(chime);
      window.clearTimeout(auto);
      window.removeEventListener("keydown", finish, true);
      overlay.classList.add("is-leaving");
      window.setTimeout(() => {
        overlay.remove();
        resolve();
      }, 280);
    };
    const auto = window.setTimeout(finish, HATCH_ANIM_MS);
    overlay.addEventListener("pointerdown", finish);
    window.addEventListener("keydown", finish, true);
  });
}
