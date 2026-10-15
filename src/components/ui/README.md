# Shared UI components (U4)

Import `Modal`, `ConfirmDialog`, `PageHeader`, `EmptyState`, and `StatusPill` from `src/components/ui`. The barrel also loads their scoped styles. Existing screens have not been migrated.

`Modal` requires an `open` state, a text `title`, and an `onClose(reason)` handler. Its close button is enabled by default. Escape and backdrop closing are opt-in through `closeOnEscape` and `closeOnBackdrop`, so each screen can retain its current close behavior. Every close request passes through the `dirty` guard. When `dirty` is true, the modal stays open and `onCloseBlocked(reason)` can show a confirmation or a save prompt; omitting the callback still keeps the draft open. The modal labels itself, traps focus, and restores focus to the opener.

`ConfirmDialog` focuses Cancel first, blocks cancellation while `pending`, and supports a destructive confirm style. `PageHeader` supplies a page heading and optional actions. `EmptyState` supplies a heading, explanation, and action. `StatusPill` uses an explicit `neutral`, `success`, `warning`, `danger`, or `info` tone instead of interpreting business statuses.

Run `npm run test:ui-components` with Node 22 to check the rendered components and dialog interactions in Edge. This test does not use application data or credentials. It needs Microsoft Edge, so it is not part of `npm test`, which stays platform-independent.
