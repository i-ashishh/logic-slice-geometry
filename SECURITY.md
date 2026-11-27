# Security Policy

- Logic Slice runs 100% client-side with zero external network requests, trackers, or APIs.
- All game progress (stars, best accuracy per level, and settings) is stored locally in browser `localStorage`.
- All dynamic UI values are rendered safely using `textContent` or numeric formatting.
