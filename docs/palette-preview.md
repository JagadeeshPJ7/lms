# INAVAP palette comparison

The preview deployment offers four palettes using the same semantic colors across public pages, sign-in, all real and sample role workspaces, quizzes, and account security. The compare control is suppressed on Vercel production. Choose a palette with the bottom-right control, or visit a preview URL with `?theme=navy`, `?theme=royal`, `?theme=emerald`, or `?theme=skillarc`. The selected palette is saved only in that browser. No backend or security behavior changes. The browser icon uses the navy concept until a final palette is selected. Final release should make the approved palette the default and remove the preview-only comparison control if not needed.

Run `node --test tests/theme-contrast.test.mjs` to verify 108 text, focus and input/selected state contrast pairs across four palettes. These are token checks, not a complete WCAG audit.
