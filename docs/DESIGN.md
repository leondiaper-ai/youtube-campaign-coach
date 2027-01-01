# Design principles

There are two looks, and Coach sits between them. Do not mix them anywhere else.

## 1. The app: Watcher, Coach, Planner

Quiet and quick to read. The data is the interest.

- **Colours and type** come from `tailwind.config.ts`. Use its names, never new hex values or pixel sizes. For charts and inline styles, use `src/lib/design/tokens.ts`.
- **Orange (`signal`)** is rationed: the active menu item and one main action per screen.
- **Green means up and red means down.** Never use them as decoration.
- **Long-form is blue and Shorts are amber**, on every page.
- **The behaviour graph** (`BehaviourGraph.tsx`) is one line and two rows: views a day, full videos, Shorts. It fits the width it's given, so nothing scrolls sideways on a phone. Names go on the most watched, once each, and only where there's room. The line never shows a zero YouTube didn't give us: `dailyViews.ts` spreads a late jump over the days it covers and stops the line where the figures stop.
- **Text people need to read** is 13px or larger, and no lighter than `muted`.
- **Depth** comes from thin lines and surface changes. Only cards have a soft shadow.

### One family

Coach, Watcher and the hub (`/intelligence`) share one look: black on top, cream underneath, tall Bricolage type for names and headings, one lit block that says where to start.

- The shell is `AppHeader` and `PageTitle` (`.band`, `.bigtype` and `.act` in `globals.css`), so every internal page gets it. Section headings are `SectionHead`.
- **Light.** Every part of the site is lit in its own two colours, falling from the header across the black (`.top` in `globals.css`): Watcher red to orange, Campaigns pink to amber, Coach violet to pink, Workspaces blue to mint, Labels teal to lime, Resources amber to coral. A page about one artist takes the artist's own colour instead (`Glow`), and each campaign card wears its artist's. Two neighbouring colours at a time, never a rainbow, and never the only thing carrying a meaning.
- **Logos.** The real Virgin Music Group and YouTube marks, top left, then the place. Never typed out as text. A label's workspace shows the label's logo instead.
- **Menu.** The three daily pages always show. The rest sit under More on a phone. Nothing scrolls sideways.
- **Measurements.** One set, at the top of `globals.css`: `--edge` (page to screen, 24px), `--pad` (box to its text), `--gap` (box to box), `--step` (section to section), `--round` (boxes) and `--round-s` (pictures in them). Every page is 1180px at its widest and starts on the same line as the logo. Use these, don't measure by eye.
- **Numbers.** `fmtNum` in `src/lib/artists.ts` writes every short figure: 2K, never 2.0K.
- **Buttons.** One set: `.btn` is an outline, `.btn.solid` is the one to press first, `.btns` spaces them, `.pick` is a menu. 44px at least, plain case. Don't style a button by hand.
- Campaign cards, Channel Behaviour, the audit and the report window share `src/components/board.css`. `BehaviourFrame` is the way back and the artist picker on every Channel Behaviour page.
- Watcher's stage reuses `coach.css` (`.wst` on top, `.wbd` underneath). The lit block is this week's first channel, with its picture in the doorway. On a phone each channel is a card with three figures, never a sideways table.
- An Ask answer is one big line, a short reason, then up to three steps with a bold label each, 75 words at most (`src/lib/ask/shape.ts` takes it apart, `ANSWERING` in `src/lib/coach/ask.ts` asks for it). It sounds like a friendly teammate: a gap is the next good thing to make. No hype, and bad news is still said. Each kind of question has its own job and its own figures (`src/lib/ask/angles.ts`): a release gets up to five steps labelled by when, and a way into Coach. Never add a button that asks what the page has already answered.
- An artist's page leads with one lit block, **Do this next**: one move, one reason, one video (`NextMove.tsx`, worked out in `src/lib/nextMove.ts`). It checks what's already out for a song before it suggests making something. Don't add a second prompt beside it. It can carry one **Check in YouTube Studio** line, since the team can see in there and we can't; never on YouTube's own pages. Under it: the question box, three figures, then **Look closer**, one line for everything else (`MoreRow.tsx`), in the order it reads as a story: what’s happening (moving now, latest video, videos or Shorts, where they watch), what works here, what the deep dive said (one line, not already done), then the gaps (**What’s missing** when there’s one real one, `src/lib/missing.ts`, and when there’s time). The line is the answer, not a label, and the figures open underneath. Anything new on this page is a row there.
- **The pages we send to YouTube** (Priority Campaigns, Channel Spotlight, Channel Health, for every territory) use `briefing.css` on top of `board.css`. People outside the team read them, so: no in-house words (`src/lib/briefingWords.ts` writes the lines, with a test), and a plan opens as its YouTube version (`?share=youtube`), with our notes on what’s late or missing taken out by `forYouTube.ts`. The same file draws the doors on Workspaces, Labels and a label's deep dives (`.way`), each lit by `glow(i)`.
- Nothing under 13px, and no small capitals. A set of figures is `.figs`: two across on a phone, never four squeezed in.
- **What's missing is drawn, not just said.** On a campaign page anything posted is a solid block and anything due and not posted is a dashed space (`TallyBoard`, and the dashed cards inside a release). `src/lib/coach/expected.ts` is the only place that decides what's due: nothing dated today or later is late, and if today's reading is partial it says "not found", never "missing".
- **Say each thing once.** On a campaign page the tally counts, the song's own row says which videos are missing, and the lit block says what to do. Before adding a line, find what it repeats and take one away. On a phone the whole campaign's list folds to one line.
- **A Premiere is checked, not assumed.** `src/lib/coach/premiere.ts` reads scheduled Premieres off the channel for whatever's coming: get it ready from two weeks out, flagged from a week out, urgent the day before. It stays quiet for channels under 25,000 subscribers, as the Planner does, and YouTube only ever sees one that's set.
- The hub is one static page, `public/intelligence/index.html`. Live campaigns come first, then a search across every artist.

### Coach campaign pages

A dark stage on top, a quiet working page underneath. Same family as Bloom and Channel Surf. Styles are in `src/components/coach/coach.css`.

- **The stage** is black and cream with the tall Bricolage type. One block is lit, and it holds the one next move. Nothing else on the page uses that colour as a fill, except the small “Next” tag and the release video in the plan.
- **The lit colour is the artist's own**, picked from their channel picture by `src/lib/coach/campaignLook.ts`. Red when the picture has no colour.
- **The strip** is one tick a day: tall is a video, short is a Short, lit is a release.
- **The plan is a storyboard.** Each thing to make is a frame in the shape it goes out in: tall for a Short, wide for a video, square for a post. The release video is lit, and anything already up shows its real picture. Swipe it, or jump by stage. Never a list of dates.
- **Under the stage** it's light: one line per release, open it for detail. No boxes inside boxes.
- **Share this plan** sends `?share=1`: no menus, no delete, no links to our tools. It's tidier, not locked, so never call it private.
- Nothing on a campaign page links to or names Bloom until Leon says so.

## 2. Deep dives

Editorial, visual and individual to the artist. `/ezra` is the standard to match.

- Take the palette from the artist's own artwork and videos. Never reuse another artist's look.
- One idea per slide. The headline states the finding, not the topic.
- Use the artist's real images throughout.
- The working goes behind the Analysis button. See `public/shared/README.md`.
- End on what to do next, not on method.

## For both

- Every colour, line and effect needs a job. If it has none, remove it.
- Fewer words. Cut anything the picture already says.
- Do not repeat a number or a point on the same page.
- It must work on a phone at 390px wide, with nothing cut off and no sideways scrolling of the page.

## Before calling it finished

Put it beside `/ezra` for a deep dive, or the live Coach page for the app.
Would a label manager understand it in ten seconds? If not, simplify it.
