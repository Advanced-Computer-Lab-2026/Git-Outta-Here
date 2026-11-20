# UI/UX Design System & Anti-Slop Guidelines
> **University Mandate**: Advanced Computer Lab (ACL) Workshop Guidelines & UX Collective ("How to De-Slopify Your Designs")
>
> **MANDATORY FOR AI CODING ASSISTANTS**: Read and verify against this document **before writing, modifying, or reviewing ANY frontend interface component, layout, modal, form, or style** in this repository. Violating these principles causes grading penalties.

---

## Executive Summary: The Core Philosophy
> *"Good UI/UX is not a collection of rules. It is a series of decisions you can defend. Make the user's next step obvious. Make every exception intentional."* — ACL UI/UX Workshop (Slide 34)

AI-generated interfaces suffer from **"AI Slop"**: generic, uncanny-valley statistical averages of boilerplate SaaS templates. We reject AI slop by combining **University ACL Workshop Directives** (all 34 slides) with the **De-Slopification Framework** (UX Collective).

---

# Part 1: De-Slopify Your Designs (UX Collective Framework)
*Reference: "How to de-slopify your designs: Tips for anyone who vibecodes" by Maya Brennan (uxdesign.cc)*

### The 6 Telltale Signs of AI "Slop" in UI Design
1. **The Typography Trap**: Relying blindly on default system fonts (*Inter*, *Roboto*, *Arial*) without establishing an intentional scale, contrasting font weights, or readable letter-spacing.
2. **Cliché Color Palettes**: Ubiquitous purple-to-indigo gradients, purple-on-white hero banners, or dark themes with neon/acid accents.
3. **The "Premium" Body Background**: Default warm cream, sand, or parchment backgrounds forced indiscriminately onto business/academic dashboards where clean neutral canvases are required.
4. **Card Monotony & Card-Soup**: Nesting boxes inside boxes inside boxes, ghost borders on every single label, uniform rounded corners on every container, and muddy drop shadows.
5. **Meaningless Motion & Fluff**: Bouncing buttons, purposeless floating animations, heavy glassmorphism/backdrop-blur over simple text, and broadsheet hairline rules separating every line of text.
6. **Emoji Clutter & Gimmicky Icons**: Stuffing emojis or decorative icon unicode into empty states, buttons, table cells, or headers to simulate design. This is an immediate marker of AI-generated slop and looks amateurish in a formal university environment.

### The 4-Tier De-Slopification Rules
- **Tier 1: Ruthlessly Reduce Visual Density**: Strip away unnecessary decorative containers, redundant card wrappers, and extra outer borders. If an item doesn't need to be compared or opened independently, it does NOT get a card container.
- **Tier 2: Explicit Design Tokens Over Vibes**: Stop using framework defaults (e.g. Tailwind `indigo-500` or random hex codes). Every color, radius, and spacing value must map to a defined design token scale.
- **Tier 3: Prioritize Information Hierarchy Over Decoration**: Every view must have **one obvious primary action**. Secondary actions must be ghost/outline buttons; destructive actions must be subdued red text/links.
- **Tier 4: Design Real Scenarios, Not Just Happy Screenshots**: Design the entire journey including loading states, empty states, conflict resolution, and actionable error messages.

---

# Part 2: Complete Slide-by-Slide Workshop Breakdown (Slides 1 – 34)

```
========================================================================================
HOW WE LEARN & DESIGN: Spot the Problem  -->  Diagnose  -->  Learn Principle  -->  Apply
========================================================================================
```

---

## Slide 1 – 2: Workshop Introduction & Structure
- **Title**: *Design the Experience. Not Just the Screen.*
- **The Six Core Modules**:
  1. Think Like a User (User goal, context, the next step)
  2. Visual Hierarchy (What deserves attention first?)
  3. Design Systems (One coherent visual language)
  4. Usability (Make the common task feel easy)
  5. Real-World Behavior (Errors, devices, and accessibility)
  6. Guiding AI (Ask for options; choose, then verify)

---

## Slides 3 – 6: Concept 1 — Think Like a User

### Spot the Problem (Slide 3 – 4: "Wanderly" Rome Tour Booking Flow)
The initial implementation of `wanderly.app/experiences/rome-walk` makes booking nearly impossible:
1. **Flaw 1 (Vague Marketing Copy)**: Hero title reads *"Unlock the magic of Rome - Experience unforgettable memories with our curated adventures."* It explains marketing slogans instead of what the user is actually booking.
2. **Flaw 2 (Unhelpful Call to Action)**: Primary button says *"Explore more"* instead of advancing the booking process.
3. **Flaw 3 (Disconnected Core Decision Details)**: The tour name (*"Rome's best-kept secrets"*), duration (*"2.5 hours"*), and group size (*"Maximum 12"*) are shoved to the bottom of the screen inside detached boxes, separated from any booking controls.

### The Principle (Slide 5: User Journey Formula)
> *"Requirements say WHAT. UX determines HOW. The same booking features can be arranged around a user's decision, or scattered across the page."*

A user journey is more than a list of screens:
$$\text{1. Find (Relevant tours)} \longrightarrow \text{2. Evaluate (Price + details)} \longrightarrow \text{3. Choose (Date + time)} \longrightarrow \text{4. Confirm (Result + next step)}$$

### The Redesign (Slide 6: One Possible Booking Redesign)
- **Left Column (Context & Details)**:
  - Clear heading: **Rome in a morning** (Subhead: *Small-group walking tour · 4.8 / 5 · 2.5 hours*).
  - Editorial description: *"About this experience: Explore historic lanes, local landmarks and the Colosseum with a licensed guide."*
- **Right Column (Focused Action Card)**:
  - Upfront pricing: **From €39 / person**
  - Intuitive selection controls:
    - *Choose your visit*: Dropdown selector `[Fri, 30 October 2026 v]`
    - Time selector: Dropdown selector `[10:30 AM v]`
  - One high-contrast primary CTA: `[Check availability]`
  - Reassuring context below CTA: *"Free cancellation up to 24 hours before"*

---

## Slides 7 – 11: Concept 2 — Visual Hierarchy & Card Discipline

### Spot the Problem (Slide 7 – 8: "Pulse Events" Card-Soup)
On `pulse.events/events/overview` ("Community Arts Evening"):
- **Flaw 1 (Page Title Trapped in Card)**: The page header is wrapped inside a rounded gray card.
- **Flaw 2 (Field Card-Soup)**: "Event information" creates a card, then nests 3 individual rounded cards inside it for *NAME (Community Arts Evening)*, *CATEGORY (Arts and Culture)*, and *ORGANIZER (Cultural Society)*.
- **Flaw 3 (Action Button Box Monotony)**: "Quick actions" creates a card, then wraps each button into separate rectangular boxes (*View more information*, *Manage participants*, *Share with friends*).

### Professional Guideline (Slide 9: USWDS Card Standard)
> *"A card is a self-contained subject or summary. Use it for independent items people may compare, select, or open. For related details on a single page, spacing, section headings, and dividers often work better than extra containers."*

#### DO vs DON'T Table: Cards
| Aspect | DON'T (AI Slop / Box Monotony) [Slide 9] | DO (Professional System) [Slide 9] |
| :--- | :--- | :--- |
| **Field Details** | Profile overview wrapping every field in a box: `[Full name: Maya Hassan]`, `[Role: Member]`, `[Status: Active]` | Use clean typography, labeled pairs, and subtle vertical spacing without boxes. |
| **Collections** | Stacking nested cards with outer containers for a single entity. | **One card per distinct entity/experience**: `[Harbour walk · 4.8 · 2h · €36]`, `[Old town food tour · 4.8 · 2h · €36]`, `[Museum highlights · 4.8 · 2h · €36]`. |

### The Redesign (Slide 10: Group Information Without Extra Cards)
- **Header**: Clean typographic title: **Community Arts Evening** (Subhead: *Cultural Society · Fri, 30 October · 6:30 PM*). No card wrapper.
- **Left Column**: Clean text sections:
  - *About*: 1-2 descriptive sentences.
  - *What you need to know*: 3 plain text columns with metadata labels:
    - **LOCATION**: Main Hall, Building C
    - **AVAILABILITY**: 68 seats left
    - **ADMISSION**: Free
- **Right Column (Single Pinned Action Card)**:
  - Card title: **Join this event**
  - Helper copy: *"Register to save your place and receive the event details."*
  - Single primary button: `[Register for event]`

### Whitespace & Empty States (Slide 11: When is Whitespace Useful?)
> *"Whitespace is useful when the page still explains the situation and offers a next step."*

#### DO vs DON'T Table: Empty States
| State Type | State Example [Slide 11] | Outcome & Evaluation |
| :--- | :--- | :--- |
| **A · Blank State** *(DON'T)* | Title: *Upcoming bookings*<br>Body: "No bookings"<br>Footer: "Showing 0 of 0 bookings" | **Unacceptable**: Creates an empty void, confusing the user on whether the system failed, is loading, or has no data. |
| **B · Useful Empty State** *(DO)* | Title: *Upcoming bookings*<br>Headline: **No upcoming trips**<br>Body: "You have no bookings yet. Find a trip and your itinerary will appear here."<br>Action: `[Explore experiences]` | **Effective**: Clearly explains the situation, provides reassurance, and presents a direct actionable path forward. |
| **University Rule on Emojis** | Inserting emojis (e.g. calendar, ticket, credit card) into empty states. | **STRICTLY FORBIDDEN**: Rely entirely on clean, professional typography and layout. Zero emojis or decorative icons. |

---

## Slides 12 – 17: Concept 3 — Design Systems & Standardized Tokens

### Spot the Problem (Slide 12 – 13: "Do These Pages Feel Like One App?")
In the Wanderly web application across 3 screens (*Explore Rome*, *My trips*, *Account*), visual consistency completely broke:
1. **Flaw 1 (Inconsistent Headings)**: *Explore Rome* used purple display serif; *My trips* used standard dark sans-serif; *Account* used large plain sans-serif with different weights.
2. **Flaw 2 (Inconsistent Button Treatments)**:
   - Screen 1: Purple rounded pill button `[Find experiences]`
   - Screen 2: Solid blue sharp rectangle button `[View my trips]`
   - Screen 3: Muted blue rounded rectangle button `[Save changes]`
3. **Flaw 3 (Inconsistent Inputs & Tags)**: Screen 1 used rounded search input and pale purple rounded tag buttons; Screen 3 used sharp white boxes with light gray borders.

### Atlassian Foundations: Tokens Over Vibes (Slide 14)
> *"Real systems specify tokens, not random values or vibes."*

#### 1. Standardized Corner Radius Roles
- **`6px`**: Interactive controls, form inputs, text fields, dropdowns, and buttons.
- **`8px`**: Cards, items, containers, and table row groupings.
- **`12px`**: Large dialogs, modals, and major panels.
- **`9999px`**: Status badges, counter pills, and tags only.
- *Strict Rule*: Never invent arbitrary radii (`3px`, `14px`, `22px`) or mix square buttons with pill inputs on the same screen.

#### 2. Spacing Scale (8px Base Unit)
$$\text{4px (0.5x)} \quad \vert \quad \text{8px (1x)} \quad \vert \quad \text{12px (1.5x)} \quad \vert \quad \text{16px (2x)} \quad \vert \quad \text{24px (3x)} \quad \vert \quad \text{32px (4x)}$$
- **Rule**: *Related elements closer together (4px – 8px). Unrelated sections farther apart (24px – 32px).*

### The Atlassian Button Rule (Slide 15: Make the Main Action Clear)
> *"Primary buttons identify the most important action. If every action is equally prominent, users must work harder to choose."*

#### DO vs DON'T Table: Button Hierarchy
| Pattern | Example Layout [Slide 15] | Assessment |
| :--- | :--- | :--- |
| **DON'T (Competing Actions)** | `Profile settings:`<br>`[Save]` (Blue) `[Cancel]` (Blue) `[Delete]` (Blue) | **Fails**: 3 identical solid primary buttons confuse the user and risk accidental data destruction. |
| **DO (Clear Hierarchy)** | `Profile settings:`<br>`Delete` (Subdued red text link) ... `[Cancel]` (Neutral outline) `[Save changes]` (Primary blue) | **Complies**: Exactly one primary CTA, safe neutral cancel, and destructive action separated and styled with caution. |

### Material Theme Builder: Tonal Roles (Slide 16)
- **1 Source Color**: `#2556AE` (University Brand Blue).
- **2 Tonal Palettes**: Tone levels `10, 25, 40, 60, 80, 95` (available tones, not separate random brand hex codes).
- **3 Named Roles**:
  - `Primary`: Solid brand `#2556AE` for primary actions.
  - `Container`: Soft tonal container `#E0E7FF` / `#F1F5F9`.
  - `Neutral Canvas`: Pure `#FFFFFF` and `#F8FAFC`.

### The Result (Slide 17: One Product. One Visual Language)
All 3 screens (*Explore Rome*, *My trips*, *Account*) unified under identical header typography, 6px input borders, 8px content cards, and `#2556AE` primary action buttons.

---

## Slides 18 – 27: Concept 4 — Usability & Progressive Disclosure

### Spot the Problem (Slide 18 – 19: Filter Overload)
On `wanderly.app/experiences`:
- **The Problem**: 12 dense dropdown filters crammed across two rows on top of the catalog:
  `[City] [Country] [Category] [Price min] [Price max] [Duration]`
  `[Rating] [Language] [Group size] [Date] [Availability] [Sort]`
- **Diagnosis**: Every filter competes for attention, overwhelming the user and pushing actual content below the fold.

### Progressive Disclosure Principle (Slide 20: Show Frequent Filters First)
> *"Show the controls people use most. Make the rest easy to find. Hide complexity, not capability."*

#### DO vs DON'T Table: Filter Organization
| Platform | DON'T [Slide 20] | DO [Slide 20] |
| :--- | :--- | :--- |
| **Desktop** | 10 to 12 competing dropdowns in rows. | `[Search city or tour]` + `[Date]` + `[Price]` + `[Filters]` button. |
| **Mobile** | Cramming tiny dropdowns off-screen. | `[Search trips]` + `[Filters (5) ->]` button that opens a full drawer. |

### The Applied Solution (Slide 21 – 22: Fewer Controls, Same Choices)
- **Surface Filter Toolbar (Slide 21)**:
  - Wide search bar: `[Search city or activity]`
  - 3 frequent filters: `[Date v]` `[Category v]` `[Price v]` + `[All filters v]`
  - **Active Filter Chips**: Below toolbar, display active constraints with instant dismissal:
    `[Rome x]` `[Under €60 x]` `[Clear all]` · *"32 experiences"*
- **All Filters Modal Panel (Slide 22)**:
  - Triggered by clicking `[All filters]`.
  - Clean two-column modal header: **All filters (12 options)** with close button `[x]`.
  - Neatly organized rows: *City (Rome)*, *Country (Italy)*, *Category (Experiences)*, *Price minimum (€0)*, *Price maximum (€60)*, *Duration (Any)*, *Rating (Any)*, *Language (English)*, *Group size (Up to 12)*, *Date (30 Oct)*, *Availability (Available only)*, *Sort (Recommended)*.
  - Footer: `Clear all` link + primary CTA `[Show 32 results]`.

### Horizontal Scrolling: When Does It Help? (Slide 23)

#### DO vs DON'T Table: Horizontal Scrolling
| Interface Type | Visual Scenario [Slide 23] | Verdict & Why |
| :--- | :--- | :--- |
| **A · Orders Table** *(DON'T)* | Table with columns: *Order #*, *Customer*, *Email*, *Status*, *Actions*. Actions column is cut off by screen edge: *"Edit / refund actions are beyond the visible columns."* | **AVOID**: Horizontal scrolling on data tables hides critical row actions, breaks scanning, and frustrates users. |
| **B · Workflow Board** *(DO)* | Kanban board with sequential columns: *New -> Packing -> Shipped -> Done*. Horizontal scroll bar tracks stage progression left to right. | **APPROVE**: Horizontal scrolling follows a logical, sequential workflow where cards move through physical stages. |

### Modal vs Full Page: Form Architecture (Slide 24 – 25)

#### DO vs DON'T Table: Modal vs Full Page
| Form Scale | Visual Scenario [Slide 24 – 25] | Correct Architectural Decision |
| :--- | :--- | :--- |
| **Long Form in Small Dialog** *(DON'T)* | "New partner application" modal squeezing Company name, Registration number, Contact name, and *"... 11 more questions below"* into a cramped popup with double scrollbars. | **NEVER USE MODAL**: Trapping long forms in small dialogs creates cramped fields, invisible validation errors, and lost work on accidental clicks. |
| **Short Confirmation Dialog** *(DO)* | "Cancel this booking? Your reserved place will be released. This cannot be undone."<br>`[Keep booking]` (Outline) `[Cancel booking]` (Subdued red solid) | **USE MODAL**: Focused, binary decisions with high stakes benefit from modal overlay focus. |
| **Complex Work on Dedicated Page** *(DO)* | "New partner application: Step 2 of 3 · Business details"<br>Multi-step wizard with progress bar, grouped sections, and `[Save draft]` / `[Continue]`. | **USE FULL PAGE [Slide 25]**: Give complex work room for groups, inline guidance, field validation, and draft saving. |

### Form Field Grouping & Concrete Hints (Slide 26)

#### DO vs DON'T Table: Form Organization
| Layout Pattern | Field Structure [Slide 26] | User Experience Impact |
| :--- | :--- | :--- |
| **DON'T (Field After Field)** | Unorganized stack: `Enter company...`, `Enter registration...`, `Enter email...`, `Enter full address...`, `Enter contact...`, `Enter additional information...` | High cognitive fatigue; generic placeholders fail to explain expected format. |
| **DO (Meaningful Groups & Hints)** | **Company**<br>- *Registered business name*: `e.g., Atlas Travel Services`<br>- *Registration number*: `e.g., 01234567`<br><br>**Contact**<br>- *Work email*: `name@company.com`<br>- *Contact person*: `e.g., Lina Hassan` | Structured semantic chunks; realistic placeholders clarify formatting without requiring an instruction manual. |

### Discoverable Row Actions (Slide 27)
> *"When using a touchscreen or keyboard, important actions must remain discoverable."*

#### DO vs DON'T Table: Table Row Actions
| Action Visibility | Table Layout [Slide 27] | Usability & Accessibility Impact |
| :--- | :--- | :--- |
| **A · Hidden Until Hover** *(DON'T)* | Rows show *Name*, *Created*, *State*. The *Actions* column is blank until the mouse hovers over row 3, revealing `•••`. | **STRICTLY FORBIDDEN**: Hover-only actions are completely inaccessible on touchscreens, impossible for screen readers, and slow down desktop power users. |
| **B · Discoverable Row Actions** *(DO)* | Every single row clearly and permanently displays its action: `Edit` link/button visible on all rows at all times. | **MANDATORY STANDARD**: User immediately sees available actions without guessing or hovering. |

---

## Slides 28 – 30: Concept 5 — Real-World Behavior & Beyond the Happy Path

### The 4 Real-World Booking Flow States (Slide 28: Design Beyond the Happy Path)
> *"A perfect screenshot is not the finished interface. The interface must explain what happened and what the user can do next."*

Every workflow must explicitly implement and design all 4 interactive states:
1. **DEFAULT**:
   - Status: **Ready to book**
   - Message: *"Choose a date and time."*
   - Clean inputs, clear call to action.
2. **LOADING**:
   - Status: **Booking in progress**
   - Message: *"Please do not submit again."*
   - Button disabled, spinner active to prevent duplicate billing or requests.
3. **SUCCESS**:
   - Status: **Booking confirmed**
   - Message: *"It is now in My bookings."*
   - Confirmation receipt, immediate next steps clearly surfaced.
4. **CONFLICT / ERROR**:
   - Status: **Time unavailable**
   - Message: *"Choose another time slot."*
   - Actionable recovery: Highlights conflicted slots, allows immediate rescheduling.

### Schedule Data: List View vs Timeline View (Slide 29)
- **LIST VIEW (Precise Details)**:
  - Best for inspecting exact times and items:
    `09:00 Walk to Piazza Navona`
    `11:00 Colosseum guided tour`
    `13:00 Lunch at Trastevere`
    `15:00 Vatican Museum`
    `18:00 Sunset viewpoint`
- **TIMELINE VIEW (Visual Sequence)**:
  - Visual horizontal blocks along a 09:00 - 19:00 time axis showing durations, gaps, and overlaps.
- **Guideline**: *List view helps check what happens next. Timeline view helps compare durations and detect conflicts.*

### Responsive Layout Adaptation: Desktop vs Mobile (Slide 30)
> *"Adapt the layout, not just its width."*

- **Desktop (1200px)**:
  - Two-column side-by-side layout: Form on the left (*Complete your booking*), summary card pinned on the right (*Booking summary: 2 guests · 1 tour · Total €78 · [Confirm booking]*).
- **Mobile (375px)**:
  - **Do NOT simply scale down fonts**.
  - Restructure the hierarchy:
    1. Summary moves **above** the fields (*Rome city walk · 2 guests · €78*) so the user maintains context while scrolling.
    2. Form inputs stack vertically in one column.
    3. Primary CTA button `[Confirm booking]` spans **full width** at the bottom for effortless thumb tapping.

---

## Slides 31 – 34: Concept 6 — Guiding AI

### Prompting AI: Vague Requests vs Clear Design Briefs (Slide 31)
> *"Requirements are not a design brief. The requirements stay the same. The second prompt gives AI a user, trade-offs and success criteria."*

#### Prompt Comparison Table
| Prompt Type | Content & Prompt Structure [Slide 31] | AI Output Result |
| :--- | :--- | :--- |
| **Vague AI Request** *(DON'T)* | *"Make a beautiful, modern travel website."*<br>Requirement copied as-is: *"A user should be able to filter trips by price, name, date, language and group size."* | Produces AI slop: generic purple hero banners, 12 crammed dropdowns, and boxes inside boxes. |
| **A Clearer Design Brief** *(DO)* | **USER + GOAL**: A traveler quickly finds a suitable tour.<br>**THE SAME REQUIREMENTS**: Filter by name, price, date, language, group size.<br>**DESIGN OPTIONS**: Suggest two easy-to-use layouts for desktop and mobile. Explain pros and cons of each.<br>**CONSTRAINTS**: Keep every filter; support small screens and reset. Do not remove filters or write code yet.<br>**VERIFY**: Explain choices, then test a real filtering flow. | Produces professional, defensible interface architectures tailored to user context. |

### The 3 Filter Layout Archetypes (Slide 32)
1. **A · Filter Toolbar**: Search bar + 2-3 frequent dropdowns. *Best for fast, frequent choices on desktop.*
2. **B · Filter Sidebar**: Left-hand navigation rail with all filter categories stacked. *Best for dense desktop e-commerce and catalogs.*
3. **C · Filter Drawer**: Search input + `[Filters (N) ->]` opening a fly-out panel. *Best when space is limited (mobile or complex dashboards).*

### The 5-Stage AI Workflow (Slide 33: Plan. Choose. Build. Test.)
> *"AI is your collaborator. You own the design decision."*

```
[01 UNDERSTAND] ──> [02 PROPOSE/EXPLORE] ──> [03 DECIDE/CHOOSE] ──> [04 IMPLEMENT/BUILD] ──> [05 VERIFY/TEST]
 Inspect flow         Ask AI for options       Explain your choice      Reuse design tokens       Check real scenarios
```
- **MANDATORY STUDENT REQUIREMENT (Slide 33)**:
  > *"A required student move: reject or modify at least one AI suggestion, and say why."*
  > Blindly accepting AI code or layout proposals results in immediate grading deductions. Defend your design decisions.

### The Closing Thesis (Slide 34)
> *"GOOD UI/UX IS NOT A COLLECTION OF RULES.*  
> *IT IS A SERIES OF DECISIONS YOU CAN DEFEND.*  
> *Make the user's next step obvious. Make every exception intentional."*  
> — Professional references: Atlassian · Material Design · USWDS

---

# Part 3: Mandatory Pre-Development Checklist

Before declaring any frontend feature complete, run through this checklist:

- [ ] **No Card Monotony**: Did I avoid wrapping every single field label in its own box? (Slide 7 – 10)
- [ ] **One Entity, One Card**: Are cards reserved exclusively for independent items users compare or open? (Slide 9)
- [ ] **Action Hierarchy (Atlassian)**: Is there exactly ONE clear primary button in this area? Are secondary actions ghost/outline? (Slide 15)
- [ ] **Design Tokens**: Are corner radii strictly `6px` (controls), `8px` (cards), or `12px` (modals)? (Slide 14)
- [ ] **Spacing Scale**: Does spacing strictly follow the 8px base unit (4, 8, 12, 16, 24, 32px)? (Slide 14)
- [ ] **Discoverable Row Actions**: Are table actions permanently visible without requiring mouse hover? (Slide 27)
- [ ] **Filter Discipline**: Are there fewer than 4 surface controls with remaining options tucked into an "All Filters" panel? (Slide 18 – 22)
- [ ] **Progressive Disclosure**: Are active filters displayed as dismissible chips? (Slide 21)
- [ ] **Modal vs Full Page**: Did I avoid trapping complex multi-step forms in tiny scrolling dialogs? (Slide 24 – 25)
- [ ] **Form Field Grouping**: Are fields grouped into semantic sections with concrete placeholder examples? (Slide 26)
- [ ] **Empty States**: Do empty lists provide clear context and a direct action button instead of a blank void? (Slide 11)
- [ ] **Zero Emojis or Icons**: Are all empty states, buttons, headers, badges, and alerts strictly free of emojis and decorative icons?
- [ ] **All Real-World States Handled**: Did I implement Default, Loading, Success, and Conflict/Error states? (Slide 28)
- [ ] **Responsive Flow**: Does the layout adapt cleanly between desktop (side-by-side) and mobile (stacked summary)? (Slide 30)
- [ ] **Zero AI Slop**: No purposeless purple gradients, no muddy parchment backgrounds, no meaningless animations, and no emoji clutter.
