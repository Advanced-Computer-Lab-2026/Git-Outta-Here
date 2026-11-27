AI Agent Guide: University Advising System (Client UI/UX)

1. Scope

This guide covers how an AI agent designs and changes the client UI of the MERN university advising system. Read it before any UI change. Layout: university-advising-system/client (React + Vite), university-advising-system/server (Express + Mongoose), docs/, and requirements.xlsx.

2. Working rules (apply to every task)

No git commands at all, including read-only ones (status, diff, log). The user manages version control. Commit or push only after the user says “commit and push”.
Explore first, then plan. Map the affected files and state the plan before editing.
Scope discipline. Change only the pages the user names. If a change would touch another page, ask first.
Backend changes need confirmation first. Suggest the fix and wait for approval. Do not change backend logic on your own.
Planning means text only. When the user asks to explore, plan or suggest, write the answer in chat and make no file edits.
Explain every design decision with reasoning. Offer options where the choice is the user’s.
Update the docs in the same task as any code change, per AGENTS.md section 3. A change is not finished until the docs match it.
Run npm test from university-advising-system/ before reporting a task done. Build the client with npx vite build in client/.
Ask before destructive actions: deleting files, reseeding a real database, overwriting data.
Never commit secrets. .env stays local.
Report honestly. Say what was run, what failed, and what was not verified.
Test accounts are used only on the localhost dev server, from the seed files. Never repeat passwords in replies.

3. Theme (Material gold, light)

Canvas #ffffff. Ink #1e1b13. Body text #4b4739. Muted #7c7767.
Primary #6d5e0f. Primary container #f4eddf. Active status green #43664e.
Error #ba1a1a. Danger text #93000a. Error container #ffdad6.
Outline #cdc6b4 (borders on cards, tables, filter bars, controls). Hover tint #faf3e5.
Table header band #f7f6f1. Booked-slot tint #fcf9ec. Free-day fill #fbf5d9.
Font: Inter Tight (plain Inter is not used). It is loaded from Google Fonts in client/src/index.css and every font stack starts with it.
The material-theme folder (css/light.css and related) is the token reference.
Do not use the guidelines’ brand blue #2556AE or the default purple. The user’s theme wins.

4. Layout and spacing

8px grid: 4, 8, 12, 16, 24, 32 px. Related items 4 to 8 px apart. Sections 24 to 32 px apart.
Radii: 6 px for controls (inputs, buttons, selects). 8 px for cards, tables, containers. 12 px for dialogs. 9999 px only for status badges and tags.
No drop shadows, gradients or decorative stripes on cards.
Phone width: 16 px side gutter, no horizontal page scroll.

5. PM preferences

Maximum 2 to 3 cards per page. Each card holds one topic.
No unnecessary whitespace.
Do not put several kinds of information in one card.
No eyebrow labels above titles.
No status pill or “Role Portal” label beside the Back button.
No duplicate page titles. The top bar shows the page name.
No emojis anywhere.

6. Components and patterns

Account and details pages: one card with pressable tabs. Identity block at top (avatar, name, email). Active status is colored text on the right of the name row, with a dot. Tabs: Account details, Academic details, and Advisor details (advising students only). A schedule card sits below the tab card when the schedule has started.
Filters: search grows in the filter bar. Other filters sit in a right-side drawer with an Apply button, which is disabled until something changes. Active filters show as tags under the bar. “Clear All” is an olive text link, underlined on hover. No “Clear Filters” button.
Tables: header band #f7f6f1, uppercase 12 px headers, 12 px / 16 px cells, first column bold, row hover #faf3e5, clickable rows where they open something. Row actions are always visible, never hover-only.
Icons: grey (#7c7767), no border. Hover shows #faf3e5, and the border appears on hover only. Icon buttons are 32 px. Use inline SVG.
Toggles: olive when on, matching the Clear All color.
Status text: Active in #43664e, danger in #93000a, no pills.
Dialogs: 12 px radius. Cancel is outlined. Destructive confirm is red. Each dialog has one primary action.

7. UI/UX guidelines (from agents/UI_UX_DESIGN_GUIDELINES.md)

Six signs of AI slop to avoid: relying on default fonts without a scale, cliché palettes, decorative background fills, card-soup (boxes inside boxes), meaningless motion, emoji or decorative icon clutter.
Tier rules: reduce density by removing unneeded card wrappers. Every value maps to a token. Each view has one obvious primary action, with secondary actions as outline or ghost. Design real states: loading, empty, error, success, conflict.
Card rule: a card is for an independent item the user compares, selects or opens. Related fields on one page use spacing and headings, not extra boxes.
Empty states: explain the situation and give one next action. No emojis, no decorative icons.
Discoverable row actions: always visible.
Filters: show two or three frequent controls, with the rest in a drawer. Active filters are dismissible chips.
Modal vs page: short binary decisions go in a modal. Long or multi-step work goes on a full page.
Forms: group fields into labeled sections with concrete placeholder examples.
Responsive: adapt the layout, not only the width.
Decisions to defend: explain choices, and reject or change at least one AI suggestion, with a reason.

8. Things to note

all button styles must match the sign in button
all white buttons should have a black stroke
all tables must match the style of the students page table
all icons should be left in the Actions column
all confirmation modals should have the same design
if an icon is in a table then the hover design must be the same as in the edit icon in the academic term page
if an icon is in a card then the hover design must be the same as the download as pdf icon in weekly schedule page
x icon that closes modals should have the same hover design as the x icon in the filters side panel