# Anti-slop design rules for Visable tools

Status: adopted 2026-12-15 (PROJECT VISABLE — REFINEMENT). First applied to
the employment code finder (`assets/css/jobcode-refinement.css`). Every new tool, and every
tool that gets touched, should follow these rules. Tokens live in `assets/css/tokens.css`
(theme: `--ac`, `--ac2`, `--t1`–`--t3`, `--bg1`, `--bg2`, `--bgI`, `--bd`, `--bd2`) and
`assets/css/ui-consistency.css` (`--vs-*` spacing, radius, touch sizes).

The idea: **the system is expert inside and plain on the surface.** Information is separated
by spacing, type and alignment, not by boxes and colours.

## 1. Banned unless they mean something

| Pattern | Why it goes | Use instead |
|---|---|---|
| A coloured stripe on one side of a card (`border-left: 4px`, `border-top: 3px`, `inset 3px 0 0`) | Decoration that looks like a status but isn't one | Heading + spacing. For a real status, a full outline plus a text label |
| A second accent colour per section (e.g. blue for occupations, magenta for industries) | Makes two equal lists look like different things | One accent, `--ac`, for the whole screen |
| Decorative ordinals: `1`/`2`, `A`/`B`, `02`, CSS `counter()` badges | They count nothing and the user can't act on them | The heading text ("직종 후보", "업종 후보") |
| Card inside card inside panel | Three borders for one piece of information | A list with hairline dividers (`border-top: 1px solid var(--bd2)`) |
| Pills (`border-radius: 999px`) on buttons, chips and badges | Turns everything into a "tag" | `border-radius: 8px` for controls, plain text for metadata |
| Icon tiles next to every heading; an icon in the dialog title | Noise; translations get no extra meaning from them | No icon. Keep icons only where they carry a warning or an external-link meaning |
| Repeated labels: a pane titled "직종 후보" whose cards each say "직종" again | Says the same thing twice | Say it once, at the highest level |
| Gradients, large shadows, hover lift (`translateY`) | Decoration | Flat surfaces; a `--bg2`-mixed quiet surface for guidance blocks |
| A large hero box in front of a one-field task | Pushes the field the user needs below the fold | A heading and one sentence, then the field |
| Several empty-state cards for one "nothing found" | Contradicting advice (e.g. "show nearest" when there are no candidates) | One empty state with the next actions |

Functional styling stays: the amber "reporting ≠ permission" warning, error colour, focus
rings, the selected state, disabled states.

## 2. Layout

- **One primary action per screen.** It is the only filled (`--ac`) button.
- **Dialog bodies are flex columns whose children never shrink**:
  `.modal-body > * { flex-shrink: 0; }` inside the tool's scope. A `min-height: 0` on a child
  let the finder's search panel collapse to 25 px and the input floated over the content below.
- Two columns only when both have room: ≥ 960 px for side-by-side result lists. Tablets in
  portrait (768 px) get one column.
- Ask steps (one question, one field) are one column, max 720 px wide.
- Phones (< 640 px): tool dialogs are a tall bottom sheet (`height: 94dvh`, radius
  `16px 16px 0 0`), the same shape as the other dialogs.
- No horizontal scrolling at 320 px. Long translations wrap (`overflow-wrap: anywhere`,
  `word-break: keep-all` for Korean).

## 3. Controls

| Control | Rule |
|---|---|
| Text input | `font-size: 16px` (smaller and iOS Safari zooms on focus), min height 52 px, radius 10 px, 1 px `--bd` border, focus = `--ac` border + 2 px outline |
| Primary button | Min 48 px tall, radius 10 px, `--ac` fill, white text (`#0f172a` in dark theme), no shadow, no movement on hover |
| Secondary / chip / answer | Min 44 px tall, radius 8 px, 1 px `--bd` border, `--bg1` fill |
| Close button | 44 × 44 px, round, transparent until hover |
| Disclosure (`<details>`) | Hairline above, 44 px summary row, chevron at the end, never the only place a legal warning lives |
| Selected item | Full 1 px `--ac` outline + light tint + the button text changes to "선택됨". Never colour alone |

## 4. Content

- Write the user's next action, not the system's internals ("API 승인키 없음" → what to do now).
- Never present a guessed classification code, eligibility, fee or deadline. When nothing
  matches, say so and offer rewording examples or the official source.
- Warnings that change what the user is allowed to do (reporting ≠ permission, office
  confirmation) are always visible, never inside a collapsed section.

## 5. Accessibility

- Focus visible on every interactive element (`:focus-visible`, 2 px `--ac`).
- Touch targets ≥ 44 px.
- Status is in words as well as colour.
- `prefers-reduced-motion: reduce` removes transitions and animations.
- Live regions (`role="status"`, `aria-live="polite"`) only on containers whose text changes.

## 6. Checks

- `scripts/check_employment_reporting_helper.mjs` asserts the finder rules statically
  (no ordinals/badges/stripes/second accent, children don't shrink, 16 px input, outline +
  text selection, one empty state).
- `tests/e2e/jobcode-refinement.spec.mjs` checks geometry and behaviour at 320–1280 px.
- When a tool is brought onto these rules, add the same two kinds of checks for it.
