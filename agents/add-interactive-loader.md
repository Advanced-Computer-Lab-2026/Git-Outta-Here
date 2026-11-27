---
description: Add InteractiveLoadingScreen to a page without changing any existing logic
---

# Add `InteractiveLoadingScreen` to Target Page

## Objective
Add `InteractiveLoadingScreen` to the target page component to display the loading mini-game and skip button while preserving **100% of existing page logic, state, effects, API calls, filters, error handling, and JSX structure**.

## Strict Invariants (Do Not Violate)
- **Zero logic changes:** Do not rename, remove, reorder, or alter existing state variables, `useEffect` hooks, callbacks, helper functions, API calls, error states, or layout classes.
- **Hook ordering:** Place any early return for the loading screen **after** all hooks (`useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`) in the component so React's Rules of Hooks are never violated.
- **Single responsibility:** Only wire up the loading screen visibility (`showLoader`), readiness (`!loading`), and skip handler (`setShowLoader(false)`).

## Reference Implementations
Follow the exact pattern already implemented in:
- `src/pages/coordinator/GraduationPlansPage.jsx`

## Step-by-Step Instructions

1. **Locate the loading state in the target page:**
   - Inspect the page component and find its existing loading boolean state (typically `const [loading, setLoading] = useState(true);`) and the function or `useEffect` that starts a new load cycle.

2. **Import `InteractiveLoadingScreen`:**
   - Add `import InteractiveLoadingScreen from '../../components/common/LoadingScreen/InteractiveLoadingScreen';` (adjusting relative `../` segments based on the target file's folder depth) alongside existing imports.

3. **Add `showLoader` state without altering `loading`:**
   - Add `const [showLoader, setShowLoader] = useState(true);` right next to the existing `loading` state.
   - Whenever the page triggers a fresh non-silent load (such as at the start of `load(false)` or inside the data-fetching `useEffect`), set `setShowLoader(true)` so the loading screen can appear again on reload or route parameter change.
   - Do **not** modify how `setLoading` itself is set or cleared.

4. **Render `InteractiveLoadingScreen` via an early return after all hooks:**
   - After all hooks, derived variables, and event handlers in the component (immediately before the main `return (`), add:
```jsx
if (showLoader) {
  return (
    <div className="<existing-root-wrapper-class>">
      <InteractiveLoadingScreen isReady="{!loading}" onSkip="{()"> setShowLoader(false)}
        label="<Existing 'Loading…' loading message or>"
      />
    </div>
  );
}
```
   - Match the page's existing root container element and class name (such as `<div className="admin-users">` or `<section className="acct-page">`) so layout framing and CSS tokens remain consistent.

5. **Leave the rest of the component untouched:**
   - Keep the existing `return (...)` block, error rendering, `loading` fallback (if reached when `showLoader` is `false`), and all child components and handlers identical to the original file.

6. **Verify after editing:**
   - Confirm no existing `useEffect` dependencies, event listeners, navigation calls, or data transformations were changed.
   - Confirm `InteractiveLoadingScreen` receives `isReady={!loading}` and `onSkip={() => setShowLoader(false)}`.