# Project Rules for Void App

- **Ready to Manual Deploy**: After completing code modifications and verifying build/type safety, ensure the app is fully ready for manual deployment via `npx expo run:android`. Do NOT automatically deploy or compile to connected devices over ADB; keep the code verified and leave deployment execution to the user.
- **Anti-AI-Slop & Pre-Approval**: Follow [antislop.md](antislop.md) design principles.
- **Apple-skill**: Follow [apple-skill.md](apple-skill.md) design principles.
- **colours**: Follow [colours.md](colours.md) design principles.
- **blur**: Follow [blur.md](blur.md) blur-related design principles.
- **checking**: Follow [checking.md](checking.md) last check before finishing.
- **Execution & Approval Rule**: When the user specifies what to do, or for tasks that are not major ambiguous architectural pivots, do not ask for approval—just implement it cleanly and verify type safety. Only ask the user when they give room to make design or product decisions.
