# Rules for every AI working on Starborn

Claude, GPT/Codex, Copilot, Gemini, Cursor: these rules are the same for all of you.

## Start and finish
1. **Read `HANDOVER.md` first.** It says what is live, what is open and what comes next.
2. **After every finished task (not just at the end), add a short note of about 5 lines to `HANDOVER.md`**: date, what you changed, PR link, what's left. Put it in the same PR as the work. Some AIs can't see their usage, so never save it for later.

## House rules
- **No merge to main and no deploy without Ruby's explicit "go" / "deploy".** Open a PR and stop.
- **Starborn stays 100% separate from LaRobotica.** Never touch the la-robotica repo or folders from here.
- Only one AI works on the same branch or local folder at a time, so nobody overwrites anyone.
- Dates are en-AU: DD/MM/YYYY.
- Content bans: never use "Chaos", "Kimba", real people's names or kids' names. Pink cherry blossoms and pink crystal are fine.
- Keep the existing witch-hat app icon.
- Run the tests (`npm test`, vitest) before asking to merge, and say if anything fails.
- Never put secret values in files, commits or chat. Token names only (e.g. `CF_GREENXGLITTER_TOKEN`).
- Keep work lean: Ruby is on limited usage. Small PRs, short replies, no extra checks nobody asked for.
