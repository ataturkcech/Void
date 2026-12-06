# Rule: Verify Before Finishing

Never report work as done until you have verified it. "It should work" is not verification. Before your final message, run every step below. If a step fails, fix the problem and re-run the whole checklist from step 1.

# Rule 0.1: after work-check:
What to always do: double check your work and be sure it has zero bugs, errors, warnings or issues.

## 1. Re-read the request
- Re-read the user's original request and every instruction in your rules and skills.
- List each requirement and mark it done or not done. If any are missing, finish them first.
- Check that you did not add anything the user did not ask for.

## 2. Run it
- Build and run the project. Do not just read the code and assume it works.
- Fix every error and every warning in the console, terminal and build output.
- Fix broken imports, undefined variables, missing files, wrong paths and type errors.
- If you cannot run something, say so explicitly. Do not claim it works.

## 3. Test behavior
- Click, tap, type into and navigate every interactive element. Confirm each one does what it should.
- Test the normal path and the edge cases: empty states, loading states, error states, very long text, missing data.
- Test rapid and repeated input, such as double taps and interrupting an animation halfway.
- Confirm that state persists or resets when it should (refresh, back navigation, closing and reopening).

## 4. Test visuals
- Check the layout at small, medium and large screen sizes, and in both orientations.
- Look for overlapping elements, clipped or overflowing text, misaligned items and broken spacing.
- Check light and dark themes if both are supported.
- Confirm that every color, size, radius, shadow and duration comes from the design tokens, with no hardcoded one-off values.

## 5. Test motion
- Every animation must be smooth, with no jumps, flicker or stutter.
- Every animation must be interruptible. Grabbing or reversing it mid-motion must not break it.
- Confirm that nothing blocks input while it animates.
- Confirm that reduced-motion mode works and still gives clear feedback.

## 6. Test accessibility
- Every interactive element is reachable by keyboard, with a visible focus state.
- Every icon-only control has a label.
- Text contrast is readable, and tap targets are large enough.

## 7. Review the code
- Remove dead code, unused files, leftover debug logs and commented-out experiments.
- Remove duplicated logic and anything that contradicts the design tokens.
- Check for obvious problems: memory leaks (listeners or timers never cleaned up), infinite loops, race conditions, unhandled errors.
- Do not silence an error to make it disappear. Find the cause and fix it.

## 8. Final report
Your final message must state:
- what you built or changed
- what you verified and how
- anything you could not verify, and why
- any known limitations or remaining issues

Do not hide problems. An honest "this part is not working yet" is always better than a false "done".