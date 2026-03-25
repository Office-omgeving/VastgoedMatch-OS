# AGENTS.md

## Project Scope

- Root scope: applies to the entire `greenflow-router` project.
- Stack: Vite, TypeScript, React, shadcn-ui, Tailwind CSS, Vitest, ESLint.
- Default working area: `src/` for app code, `public/` for static assets, `supabase/` for backend-related config.

## Working Commands

- Install dependencies: `npm i`
- Start dev server: `npm run dev`
- Build production bundle: `npm run build`
- Run lint: `npm run lint`
- Run tests: `npm run test`

## Workflow Orchestration

### 1. Plan Mode Default

- Enter plan mode for ANY non-trivial task (3+ steps or architectural decisions).
- If something goes sideways, STOP and re-plan immediately; do not keep pushing.
- Use plan mode for verification steps, not just building.
- Write detailed specs upfront to reduce ambiguity.

### 2. Subagent Strategy

- Use subagents liberally to keep main context window clean.
- Offload research, exploration, and parallel analysis to subagents.
- For complex problems, throw more compute at it via subagents.
- One task per subagent for focused execution.

### 3. Self-Improvement Loop

- After ANY correction from the user, update `tasks/lessons.md` with the pattern.
- Write rules for yourself that prevent the same mistake.
- Ruthlessly iterate on these lessons until mistake rate drops.
- Review lessons at session start for the relevant project.

### 4. Verification Before Done

- Never mark a task complete without proving it works.
- Diff behavior between main and your changes when relevant.
- Ask yourself: "Would a staff engineer approve this?"
- Run tests, check logs, and demonstrate correctness.

### 5. Demand Elegance (Balanced)

- For non-trivial changes, pause and ask "is there a more elegant way?"
- If a fix feels hacky: "Knowing everything I know now, implement the elegant solution."
- Skip this for simple, obvious fixes; do not over-engineer.
- Challenge your own work before presenting it.

### 6. Autonomous Bug Fixing

- When given a bug report: just fix it. Do not ask for hand-holding.
- Point at logs, errors, and failing tests, then resolve them.
- Zero context switching required from the user.
- Go fix failing CI tests without being told how.

## Task Management

1. **Plan First**: write the plan to `tasks/todo.md` with checkable items.
2. **Verify Plan**: check in before starting implementation.
3. **Track Progress**: mark items complete as you go.
4. **Explain Changes**: provide a high-level summary at each step.
5. **Document Results**: add a review section to `tasks/todo.md`.
6. **Capture Lessons**: update `tasks/lessons.md` after corrections.

## Core Principles

- **Simplicity First**: make every change as simple as possible. Impact minimal code.
- **No Laziness**: find root causes. No temporary fixes. Senior developer standards.
- **Minimal Impact**: changes should only touch what is necessary. Avoid introducing bugs.
- **Deployment Safety**: never deploy anything live unless the user explicitly asks for deployment.
- **Netlify Guardrail**: only push live to Netlify when the user clearly says something like `zet dit live op netlify`.

## Live Verification Guardrails

- If a frontend change depends on a new or changed Supabase Edge Function route, do not call it "done" until the matching function is deployed to the same Supabase project as the frontend and the remote version/timestamp has been checked.
- When a new UI action calls an Edge Function, verify the live path end-to-end after deploy: confirm the remote function version changed, then reproduce one real request against the live project instead of assuming the local code path proves production behavior.
- If the UI only shows a generic function error, inspect the actual backend response or logs before concluding the fix worked; do not stop at a successful local build or a successful deploy command.

## Final Response

- End every completed task with a super short recap in a fixed 3-line format.
- Use these exact labels in this order:
  - `Gevraagd:` what the user asked for.
  - `Gedaan:` what was completed.
  - `Nog te doen:` what the user still needs to do, or `niets`.
- Keep each line very short and scannable. Do not turn the recap into a paragraph.
