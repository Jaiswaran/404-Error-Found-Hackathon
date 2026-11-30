# The Last Transmission

> A haunted, interactive 404 experience. Tune an abandoned radio receiver, recover the last signal, and restore a lighthouse to find your way home.

**Live demo:** https://404-error-found-d028e9h3d-jaiswaran.vercel.app  
**Repository:** https://github.com/Jaiswaran/404-Error-Found-Hackathon

## The story

A page has vanished, but its last radio signal is still out there. Visitors who arrive at a missing URL encounter an abandoned signal station. They tune the receiver to **33.2 FM**, recover the transmission, and follow it to a lighthouse lost in a storm. A small physics-based battery-launch game lets them restore the beacon. A persistent **Return Home** link keeps the experience useful: getting lost should be interesting, not frustrating.

This project was built for the **haX.baby 404 Hackathon — Transmission #002** and follows the **Haunted** world direction: blackout cabinet `#12090c`, bone-white lettering `#f1e6d6`, recording red `#ff5c61`, and tuning phosphor `#9dff7a`.

## Experience walkthrough

1. Open the homepage and interact with the radio frequency tuner.
2. Tune the receiver to **33.2 FM** until the signal locks.
3. Select **Check Signal**. The browser makes a full-page request to `/signal-lost`, an intentional not-found route.
4. On the 404 experience, launch the battery towards the lighthouse charging socket. Drag the battery backwards and release, or adjust launch angle and power.
5. Restore the lighthouse, then use **Return Home** to return to `/`.

## Features

- **Interactive radio:** frequency tuning, signal-strength feedback and a 33.2 FM lock point.
- **Custom 404:** Next.js not-found experience for arbitrary missing top-level and nested URLs.
- **Lighthouse game:** Canvas 2D rendering, custom battery physics, collisions, particles, trajectory preview, angle/power controls and restoration sequence.
- **Keyboard play:** arrow keys aim, Space/Enter launches, and R reloads. Pointer and touch dragging are also supported.
- **Atmospheric audio:** opt-in Web Audio effects for radio lock, launch, impacts, failed shots, lighthouse restoration and storm ambience.
- **Visitor escape route:** visible Return Home link on the 404 screen.
- **Reduced motion:** intro animation can be skipped and motion preferences are respected by the experience.

## Hackathon requirements addressed

| Requirement | Implementation |
|---|---|
| Missing routes show a custom 404 | `app/not-found.tsx` renders `NotFoundExperience`. |
| Genuine HTTP 404 status | Uses the Next.js App Router not-found boundary; `/signal-lost` calls `notFound()`. No rewrite to a 200 homepage. |
| A useful way out | Persistent `Return Home` link points to `/`. |
| Public live URL and source | Deployed on Vercel; source is public on GitHub. |
| One coherent theme | Haunted radio station and lighthouse, with the official Haunted palette. |
| Interaction and discovery | Tune the radio and complete the lighthouse rescue game. |
| Sound starts silent | Sound toggle is visible; audio is opt-in. |

### Judging criteria

| Category | Weight |
|---|---:|
| Weirdness & originality | 30 |
| Helpfulness while lost | 20 |
| Craft & code quality | 20 |
| Delight & interaction | 15 |
| Accessibility & performance | 15 |

## Tech stack

- **Next.js 15 App Router** — routing, server rendering and genuine 404 handling.
- **React 19 + TypeScript** — UI and application/game logic.
- **Tailwind CSS 4** — responsive styling.
- **Canvas 2D API** — lighthouse game renderer.
- **Web Audio API** — procedural sound effects and ambience.
- **Motion for React** — interface transitions.
- **Lucide React** — icons.
- **Vercel** — deployment.

The core experience does not require a database or backend service.

## Run locally

### Requirements

- Node.js 20 or later (recommended)
- npm

### Setup

```bash
git clone https://github.com/Jaiswaran/404-Error-Found-Hackathon.git
cd 404-Error-Found-Hackathon
npm install
npm run dev
```

Open http://localhost:3000.

### Production build

```bash
npm run build
npm run start
```

### Available scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Create production build |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |

## How 404 routing works

- `app/page.tsx` renders the radio station homepage.
- `app/not-found.tsx` renders the custom not-found experience.
- `components/NotFoundExperience.tsx` contains the visitor-facing 404 page.
- `app/signal-lost/page.tsx` calls Next.js `notFound()` so the recovered transmission leads to a genuine not-found response.
- Any unmatched route is handled by the App Router not-found boundary.

Do not replace this with a redirect to `/404` or a rewrite that returns HTTP 200. The hackathon requires the actual document response to be 404.

### Verify the status codes

Run the production server locally, then execute:

```bash
# Homepage: expected 200
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/

# Missing top-level route: expected 404
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/this-does-not-exist

# Missing nested route: expected 404
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/deeply/nested/missing-page

# Intentional lost-signal route: expected 404
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/signal-lost
```

| Route | Expected status |
|---|---:|
| `/` | `200` |
| `/this-does-not-exist` | `404` |
| `/deeply/nested/missing-page` | `404` |
| `/signal-lost` | `404` |

Also test the deployed host with both a shallow and nested nonsense URL. In browser DevTools, inspect the document request in the Network panel and confirm its status is 404. A page that merely looks like a 404 is not sufficient.

## Accessibility and performance checks

- Audio starts muted and requires an explicit visitor action.
- The station intro has a Skip Intro control.
- The intro is skipped when `prefers-reduced-motion: reduce` is enabled; the game also reads this preference.
- Buttons, sliders and game controls have accessible labels/names.
- The game supports keyboard operation as well as pointer/touch input.
- Test at 360px mobile width, keyboard-only navigation, readable contrast, slow connections and browser-console errors before submission.

## Project structure

```text
app/
  page.tsx                  # Radio station homepage
  not-found.tsx             # Custom Next.js 404 boundary
  signal-lost/page.tsx      # Intentional not-found route
  layout.tsx                # Root layout and metadata
  globals.css               # Global styles and motion preferences

components/
  SignalStation/            # Radio tuner and signal indicator
  LighthouseGame/           # Canvas game and controls
  Effects/                  # Cloud, transition and restoration effects
  UI/                       # Home and sound controls
  NotFoundExperience.tsx    # Full 404 experience

lib/
  radio.ts                  # Frequency and signal calculations
  sound.ts                  # Procedural Web Audio engine
  game/                     # Physics, collision, renderer and types

public/images/              # Storm-cloud image layers
```

## AI disclosure

AI assistance was used during development. Keep this disclosure accurate and complete for the final submission:

- **Google AI Studio:** initial project prototyping/scaffolding and development assistance.
- **ChatGPT (OpenAI):** implementation assistance, debugging, code review and README preparation.

Review and test the final source code and behaviour as a project team before submitting.

## Asset credits

- **Fonts:** Cormorant Garamond, DM Sans and IBM Plex Mono, loaded through `next/font/google`.
- **Icons:** Lucide React.
- **Motion:** Motion for React.
- **Storm-cloud photographs:** `public/images/storm-clouds-dark.jpg` and `public/images/storm-clouds-lit.jpg`.

**Attribution follow-up required:** the repository does not currently record the original creator/source or licence for the two storm-cloud photographs. Confirm whether they are original or third-party assets and add the photographer/source and licence here before final submission if applicable. Do not claim third-party work as original.

## Privacy and safety

- No login or personal information is required.
- No database is needed for the core experience.
- No pop-up traps, crypto miners or visitor-facing trackers are part of the intended experience.
- Sound is silent until the visitor enables it.

## Final submission checklist

- [ ] Public live website is reachable.
- [ ] A top-level missing URL displays the custom 404 and returns HTTP 404.
- [ ] A nested missing URL displays the custom 404 and returns HTTP 404.
- [ ] Homepage and required assets return HTTP 200.
- [ ] Public repository includes source code and runnable setup instructions.
- [ ] AI tools and their uses are accurately disclosed.
- [ ] Third-party image, font and library credits/licences are verified.
- [ ] Mobile, keyboard-only and reduced-motion behaviour are checked.
- [ ] Optional: record a short walkthrough showing radio tuning, lighthouse gameplay and the real HTTP 404 check.

## Official hackathon brief

- [404 Hackathon — Event page](https://www.hax.baby/hack404)
- [404 Hackathon — Official problem statement](https://hax.baby/hack404/problem)

---

**The Last Transmission** — Somewhere in the darkness, a signal is still waiting.