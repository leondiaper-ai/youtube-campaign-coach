# YouTube Campaign Coach

Tools that help artist and label teams plan, run and review a campaign on YouTube.
Live at https://youtube-campaign-coach.vercel.app

Read `docs/PRODUCT.md` before changing what a tool says or recommends.
Read `docs/DESIGN.md` before changing how anything looks.

## Where things are

| Tool | Page | Code |
|---|---|---|
| Watcher | `/growth`, `/watcher/[slug]` | `src/components/ChannelHealthBoard.tsx`, `src/lib/channelScore.ts` |
| Coach | `/coach/[slug]` | `src/components/coach/`, `src/lib/coach/`. `readCampaign.ts` works out everything the page shows. **Ask** (`src/components/ask/AskBar.tsx`, `ask.ts` for a campaign, `src/lib/ask/channels.ts` for a list of channels or one artist) sends what's on the page to Claude with a question, plus the full detail on any artist the question names (`namedIn`: from the UK list that's anyone we follow except artists only a label works with), YouTube's advice, and what our deep dives taught us (`src/lib/ask/know.ts`: ideas only, never a deck's figures, and never which artist an idea came from). Opening a **snapshot** (`ShareSnapshot.tsx`) asks the same route to write what's happening and a three-step plan, and falls back to a plain next step. It's on campaigns, artist pages, Channel Health, Active Campaigns, label pages and team boards opened with their key: read only, only that workspace's channels, never on a page sent to an artist or to YouTube. Every question is paid for in `src/lib/ask/pay.ts`, 30 a day for each workspace (`ASK_A_DAY`). It spends the same prepaid Vercel AI credit as the deep dive writer, stops for good at `ASK_BUDGET` (counted in Redis at `coach:ask:spent`), and `COACH_ASK=off` turns it off. Ask Leon before raising the limit |
| Content Planner | `/coach` | `src/app/coach/page.tsx`, `src/lib/planEngine.ts` |
| Label workspaces | `/labels/[label]` | `src/lib/labels.ts`, `src/middleware.ts`, `src/lib/labelAccess.ts`. **Nothing of a label's opens without that label's login.** The middleware checks every address, `/api` included. A route that takes a plan, note or label in the body calls `labelRefused` before it reads or changes anything. `listPlans()` leaves label plans out unless asked with `labels: true` |
| Deep dives | `/ezra`, `/idles` and others | `public/<name>/index.html`, linked in `next.config.js`. What each one said to do is one list, `public/intelligence/advice.json`, read by the hub, artist pages and Ask (`src/lib/deepDiveAdvice.ts`). A new deck on the hub needs a line there, with no figures, dates or plans in it: the hub is public. A test checks |
| Bloom, the self-serve deep dive (a working name, set as `NAME` in `rack.js`) | `/deep-dive`, `/deep-dive/[id]` | Screens in `public/deep-dive/` (`maker.css` and `rack.js` are ours: black, cream, striped signs, one colour at a time, with mist, film grain and liquid metal from `metal.js` inside whatever is lit, kept in the same family as Channel Surf; the decks wear the artist’s look instead), thinking in `src/lib/deepdive/` (`look.ts` takes the colours from their banner, picture, sleeves and videos and lays out the covers, `moment.ts` is the deck for one video that has taken off, `analyse.ts` finds, `world.ts` hears how they talk, `direct.ts` picks the one or two big ideas and draws the pattern, the holes and the plan, `chapters.ts` does the channel today, the Shorts and the fans, `intel.ts` holds what past dives taught us, `story.ts` puts it in order, `practice.ts` holds YouTube’s advice, `profile.ts` checks the ten biggest videos against it and draws the channel page mock-up, `numbers.ts` is the Analysis sheet, `library.ts` holds our past decks and how we think, `writer.ts` has Claude rewrite the headlines and checks every line, `jobs.ts` holds what people come for and which pages each one gets, `tighten` in `jobs.ts` keeps a deck to ten pages (twelve for the full one) and puts the rest behind “There’s more, if you want it” at the end: before adding a page, say which one it replaces, and after that `onwardHtml` in `rack.js` offers the next deck for the same artist, `effort.ts` sets where the work goes against where the views come from, and how a DJ’s channel is read (sets, not live versions), `agree.ts` makes the choices more than one page depends on (the video new visitors see first, what the release is) and `clashes` reads a finished deck for pages that disagree, which a test runs on every kind of deck: any page that names a song and a kind of video says so in `makes`, and the calendar follows it, `brief.ts` asks the questions (what's coming, singles, planned videos, best asset, footage: the same few whatever they came for, always skippable), and `assetSlide` in `direct.ts` turns the best asset into a page of formats, `tools.ts` raises Premieres, trailers, streams, playlists and chapters only when the channel's own figures give a reason, `compare.ts` sets the videos they've planned against the last campaign, `after.ts` is the live check-in and the post-release deck that checks the first one, `facts.ts` picks the numbers people watch while they wait, `live.ts` is campaign mode: the live page above a deep dive, counted from two weeks before the first single, or the last seven days, drawn by `public/deep-dive/live.js`, `tongue.ts` puts fans' comments into English and screens them, `claude.ts` is the only place it spends money), routes in `src/app/api/deep-dive/`. The analysis uses no AI and every figure comes from it. The headline writer is off unless `DEEP_DIVE_WRITER` is `on`, is paid for by a Claude developer account or prepaid Vercel AI credit, and falls back to the plain deck. Saved in Redis under `dd:` (campaign dates in `dd:camp:`, release artwork in `dd:art:`, never in the deck). One link holds the live page, the deep dive and, two weeks after release, the post-campaign deck. Only decks made with `canGoLive` offer it, so ones shared earlier stay as they were. **Making, reading and sharing never needs a sign-in.** Only adding your own dates or artwork does, with Face ID or a fingerprint (`people.ts`, `key.js`, `api/deep-dive/me`), and what's added is only seen by that team until they open it up in Share (`dd:own:` says whose a deck is; decks without one open as they always did). `learn.ts` is the loop: each finished campaign leaves verdicts in `dd:case:`, never a name, date or artwork, and whether it beat the last one in `dd:went:`, kept 30 days until the owner records YouTube's written yes at `/deep-dive#learned` (`dd:approved`), then 36 months. Never record it for him, or switch it on any other way. Lessons are only used once the owner approves them at `/deep-dive#learned`. Every channel anyone looks up is collected the way Watcher does, each with its own figures and never added up: ids in `dd:used`, figures in `dd:chan` for 30 days. After a deck is made, `lookAgain` re-reads the two looked at longest ago, because YouTube only lets figures stay past 30 days if they're refreshed. **What we gather first is our own: behaviour, not YouTube's figures.** `lens.ts` is what stops teams (“Not right now” and why), which pages get read, how a campaign felt, and what fans tap on Channel Surf next to what teams plan; `public/deep-dive/ask.js` has the buttons, and the try-this-instead each answer gets. Keep it to one tap, always skippable, and give something back for it. `pulse.ts` keeps monthly tallies in `dd:pulse:` of all that and of what people come for, plan and act on, from a fixed list: never a person, an artist or anything typed, only on the live site, and never the owner. `market.ts` is what a typical channel does by size and what most are missing, one nameless line per channel in `dd:market`. It and the tallies of what channels need wait for the same yes, and taking it back deletes them. `card.ts` is the picture and words a shared deck shows in WhatsApp and the like: the artist's name, colours and channel picture, never for a private deck (`shared.ts`), with `public/deep-dive/share.jpg` for the front page. `veil.ts` sends a private release to the headline writer under a stand-in name |
| Channel Surf | https://channel-surf.vercel.app | Its own Vercel project, built from `channel-surf/`. Data comes from `src/app/api/surf/` and `src/lib/surf.ts` here. Fan taps are saved in Redis under `fans:`, apart from campaign data; read them at `/api/surf/wish?all=1`. Reads the YouTube API directly, not Watcher. Written for fans, not music people: plain words, clear in a second. Always positive, and never links to or names our tools |

Next.js 14 on Vercel. Saved data lives in Upstash Redis. There is no other database.

## How to work

1. Start from the latest `origin/main`, on a new branch. The local `main` is often far behind.
2. Make the smallest change that does the job.
3. Run `npm test`, then use the `verify` skill.
4. Merge to `main`. That deploys the site.
5. Check the live page, then report in a few plain sentences: what changed, the link, anything unproven.

One session per deliverable. When the job changes, say so and suggest a new session.

## Ship without asking

Copy, layout and logic changes, once `npm test` and `verify` pass.

## Ask Leon first

- Deleting or rewriting saved campaign data.
- Changing passwords, access, environment variables, schedules or anything that costs money.
- Changing a deck that has already been shared. `/amyl` must stay exactly as it is.
- Sending anything to anyone outside the team.
- Making Market Watch or anything under `/labs` public.

## Always

- This repository is public. Never commit keys, private figures, unreleased plans or personal contact details.
- Leon does not log in to Vercel. Never design a step that needs him to.
- Use Watcher for YouTube figures. Do not type numbers in by hand.
- Never add to `scripts/known-failures.json` to get a change out. Fix the cause.
- If a rule changed on purpose, update its test in the same commit.
