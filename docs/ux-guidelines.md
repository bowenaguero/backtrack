# UX guidelines

Rules for the upload screen, and for any new screen. `e2e/upload-ux.spec.ts` checks the ones a machine can
check; the rest are for review.

## Rules

1. **Lead with the answer.** The headline is the number that matters. History events are never added together
   with other records (cookies, logins, extensions, settings). One noun per thing: events, records, rows.
2. **Nothing destructive by accident.** Replacing or clearing loaded evidence asks first and says what is lost
   and what stays. The safe action is the easiest one. Destructive controls stay quiet until hovered or focused.
3. **Dashed means "drop here".** A card that holds results has a solid border. Text never sits on the animated
   background without an opaque surface behind it.
4. **Say where data came from.** Every source file shows its size and SHA-256. Dates show their time zone. Say
   what was not read.
5. **One primary action per state,** with the same style in every state.
6. **Ask for a choice in place.** A required choice replaces the drop zone, takes focus, closes on Escape, and
   shows enough to tell the options apart.
7. **Announce every step.** One `role="status"` region is always mounted; errors use `role="alert"`.
8. **Readable and touchable.** Text meets WCAG AA contrast (`text-gray-400` is the faintest text on the dark
   background). Touch targets are at least 44px on touch screens. Icon or shortened labels keep an accessible
   name that contains the visible text.
9. **Honest on touch.** Never tell a phone to drag or to pick a folder.
10. **Plain words,** no jokes about evidence, and no new network call on the upload path.
11. **Every line earns its place.** Say a thing once, at the moment it matters. No internal terms ("-wal",
    "restored"). If a number, chip or button already says it, cut the sentence.

## Reviewing a UI change

1. `npm run test:e2e -- e2e/upload-ux.spec.ts --project=chromium` (CI runs this on every pull request).
2. Capture every state on desktop and on a touch phone, before and after:
   `npm run dev`, then `node scripts/ux-screenshots.mjs --out tmp/ux/after`.
3. Have someone who did not write the change compare the two sets against the rules above.
