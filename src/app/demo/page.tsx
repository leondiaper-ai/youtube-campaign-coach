import Image from 'next/image';
import Link from 'next/link';
import CopyDates from './CopyDates';

export const metadata = {
  title: 'From release dates to a YouTube rollout — VMG YouTube',
  description: 'Watcher, Content Planner and Campaign Coach in one walkthrough.',
};

const VACCINES_DATES = [
  '15 Jan 2027 — 10 Years Too Far single release, album announce + video',
  '19 Feb 2027 — The Dirt single',
  '2 Apr 2027 — Jean Goodsprings single',
  '30 Apr 2027 — Headline dates announce + pre-order',
  '4 May 2027 — Artist presale',
  '7 May 2027 — Album release + general tour on sale',
].join('\n');

const step = 'm-0 text-[13px] font-extrabold uppercase tracking-[0.14em] text-[#2C25FF]';
const tool = 'm-0 mt-1 text-[26px] font-black leading-tight text-[#15151A]';
const desc = 'm-0 mt-2 text-[16px] leading-snug text-[#4A4A55]';
const shot = 'block h-auto w-full rounded-[10px] border border-[#DEDAD0] bg-white';
const open = 'mt-4 inline-flex items-center gap-1.5 rounded-[10px] border-2 border-[#15151A] px-3.5 py-2 text-[14px] font-bold text-[#15151A] no-underline hover:border-[#2C25FF] hover:text-[#2C25FF]';

function Arrow() {
  return <div aria-hidden className="hidden items-center justify-center lg:flex">
    <div className="h-0 w-0 border-y-[14px] border-l-[20px] border-y-transparent border-l-[#2C25FF]" />
  </div>;
}

export default async function DemoPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = (await searchParams) ?? {};
  // Simplified layout, opt-in until reviewed.
  const simple = (Array.isArray(sp.preview) ? sp.preview[0] : sp.preview) !== '0';
  return (
    <main className="min-h-screen bg-[#F6F3EC] px-5 py-10 text-[#15151A] sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1360px]">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <p className="m-0 text-[13px] font-extrabold uppercase tracking-[0.16em] text-[#2C25FF]">VMG YouTube · Watcher + Campaign Coach</p>
          <p className="m-0 text-[14px] font-semibold text-[#6B6A72]">Virgin Music Group</p>
        </header>
        <h1 className="m-0 mt-3 text-[40px] font-black leading-[1.03] tracking-[-0.02em] sm:text-[56px]">From release dates to a YouTube rollout</h1>
        <p className="m-0 mt-3 max-w-[900px] text-[18px] leading-snug text-[#4A4A55]">
          Give more label teams a clear plan for building discovery on YouTube and sustaining it after release.
        </p>

        <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_auto_1.55fr_auto_1fr] lg:gap-4">
          <section className="lg:pt-5">
            <p className={step}>1 · See what’s happening</p>
            <h2 className={tool}>Watcher</h2>
            <p className={desc}>Which artist channels are growing, what’s been uploaded and where activity has gone quiet.</p>
            <div className="mt-4 grid gap-2">
              <Image className={shot} src="/demo/watcher-kpi.png" alt="Watcher channel health: active, occasional and inactive channels" width={1134} height={252} />
              <Image className={shot} src="/demo/watcher-rows.png" alt="Watcher table of artist channels with trend, activity and formats" width={1132} height={280} />
            </div>
            <Link target="_blank" rel="noopener noreferrer" href="/growth" className={open}>Open Watcher →</Link>
          </section>
          <Arrow />
          <section className="rounded-[22px] border-[3px] border-[#2C25FF] bg-[#FBFAF6] p-5 shadow-[0_18px_40px_rgba(44,37,255,0.12)] sm:p-6">
            <p className={step}>2 · Turn dates into a plan</p>
            <h2 className={tool}>Content Planner</h2>
            {simple ? <>
              <div className="mt-5 rounded-[16px] bg-[#EEF0FF] p-4 sm:p-5">
                <h3 className="m-0 text-[20px] font-black leading-snug text-[#15151A]">Build a YouTube plan from release dates</h3>
                <p className="m-0 mt-2 text-[15px] leading-snug text-[#15151A]">
                  Copy the dates below. In Content Planner, pick <b>The Vaccines</b>, name the campaign <b>“Live demo”</b>, paste the dates and click <b>Build Rollout</b>.
                </p>
                <div className="mt-3"><CopyDates text={VACCINES_DATES} /></div>
                <Link target="_blank" rel="noopener noreferrer" href="/coach" className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] bg-[#2C25FF] px-4 py-2.5 text-[15px] font-bold text-white no-underline hover:bg-[#1F19D6]">
                  Open Content Planner →
                </Link>
              </div>
              <Link target="_blank" rel="noopener noreferrer" href="/coach/the-vaccines-can-t-kill-a-fire-with-kindness" className="mt-3 inline-block text-[14px] font-semibold text-[#6B6A72] underline decoration-[#C9C4B8] underline-offset-4 hover:text-[#2C25FF]">
                See the finished rollout
              </Link>
            </> : <>
            <p className="m-0 mt-2 text-[17px] font-bold leading-snug text-[#15151A]">Paste in release dates → get a recommended YouTube upload schedule.</p>

            <div className="mt-5 rounded-[16px] bg-[#EEF0FF] p-4">
              <p className="m-0 text-[14px] font-extrabold text-[#2C25FF]">Try it live in three steps</p>
              <ol className="m-0 mt-2 grid list-decimal gap-1.5 pl-5 text-[14px] marker:font-bold marker:text-[#2C25FF] leading-snug text-[#15151A]">
                <li>Copy The Vaccines’ real release dates below.</li>
                <li>Open the Content Planner. Pick <b>The Vaccines</b> as the artist and name the campaign <b>Live demo</b>.</li>
                <li>Paste the dates into Campaign timeline and press <b>Build Rollout</b>.</li>
              </ol>
              <div className="mt-3"><CopyDates text={VACCINES_DATES} /></div>
              <Link target="_blank" rel="noopener noreferrer" href="/coach" className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] bg-[#2C25FF] px-4 py-2.5 text-[14px] font-bold text-white no-underline hover:bg-[#1F19D6]">
                Open the Content Planner →
              </Link>
            </div>

            <p className="m-0 mt-5 text-[13px] font-bold text-[#6B6A72]">What the team pastes in (from a Slack message, an email or the label release calendar)</p>
            <Image className={`${shot} mt-2 max-w-[520px]`} src="/demo/planner.png" alt="Content Planner with release dates pasted into the campaign timeline" width={780} height={258} />
            <p className="m-0 mt-4 text-[13px] font-bold text-[#15151A]">↓ What comes out: a YouTube upload schedule for the whole campaign</p>
            <Image className={`${shot} mt-2`} src="/demo/targets.png" alt="Full campaign asset targets for The Vaccines" width={1020} height={174} />
            <Link target="_blank" rel="noopener noreferrer" href="/coach/the-vaccines-can-t-kill-a-fire-with-kindness" className={open}>See The Vaccines’ rollout →</Link>
            </>}
          </section>
          <Arrow />
          <section className="lg:pt-5">
            <p className={step}>3 · Keep it moving</p>
            <h2 className={tool}>Campaign Coach</h2>
            <p className={desc}>What’s live, what’s due next and where a follow-up is missing.</p>
            <ol className="m-0 mt-4 grid list-none gap-2 p-0 text-[15px] font-bold">
              {[['Warm-up', 'done'], ['Singles', 'now'], ['Album week', ''], ['Post-release', '']].map(([name, state]) => (
                <li key={name} className="flex items-center gap-3">
                  <span aria-hidden className={`h-3.5 w-3.5 rounded-full border-[3px] ${state === 'now' ? 'border-[#C2410C] bg-[#C2410C]' : state === 'done' ? 'border-[#2C25FF] bg-[#2C25FF]' : 'border-[#C9C4B8] bg-transparent'}`} />
                  {name}{state === 'now' && <span className="text-[#C2410C]">· now</span>}
                </li>
              ))}
            </ol>
            <div className="mt-4 max-w-[280px] rounded-[12px] border border-[#DEDAD0] bg-white p-3" aria-label="Example from Campaign Coach: Roses is missing a visualiser">
              <p className="m-0 text-[12px] font-bold text-[#6B6A72]">Follow-up · Roses</p>
              <div className="mt-2 grid aspect-video w-[160px] place-items-center rounded border-2 border-dashed border-[#E3A595] bg-[#FFF6F3] text-[13px] font-bold text-[#9B2C14]">+ Visualiser</div>
              <p className="m-0 mt-1 text-[11px] font-semibold text-[#9B2C14]">Missing</p>
              <p className="m-0 mt-2 text-[12px] leading-snug text-[#4A4A55]">Why: it only has a lyric video. Each new format is another way for fans to discover the song.</p>
              <span className="mt-2 inline-block rounded-[8px] bg-[#15151A] px-3 py-1.5 text-[12px] font-bold text-white">+ Add to plan</span>
            </div>
            <p className="m-0 mt-4 border-l-[3px] border-[#2C25FF] pl-3 text-[14px] leading-snug text-[#4A4A55]">
              {simple ? <>
                Built around YouTube’s{' '}
                <a href="https://artists.youtube/resources/multi-format-release-strategy/" target="_blank" rel="noopener noreferrer" className="font-bold text-[#15151A] underline">multi-format release guidance ↗</a>, from warm-up through post-release.
              </> : <>
              Recommendations follow YouTube’s{' '}
              <a href="https://artists.youtube/resources/multi-format-release-strategy/" target="_blank" rel="noopener noreferrer" className="font-bold text-[#15151A] underline">multi-format release strategy ↗</a>:
              Shorts, video and live in every phase, so songs stay discoverable after launch.
              </>}
            </p>
            <Link target="_blank" rel="noopener noreferrer" href="/coach/chvrches-chvrches-campaign" className={open}>See CHVRCHES mid-campaign →</Link>
          </section>
        </div>

        {!simple && <footer className="mt-12 flex flex-wrap items-center gap-3 border-t border-[#DEDAD0] pt-6">
          <p className="m-0 mr-1 text-[13px] font-extrabold uppercase tracking-[0.16em] text-[#C2410C]">Live demo</p>
          <Link target="_blank" rel="noopener noreferrer" href="/coach" className="rounded-full border-2 border-[#15151A] bg-white px-4 py-2 text-[15px] text-[#15151A] no-underline hover:border-[#2C25FF]">
            <b>The Vaccines</b> — build a plan from release dates
          </Link>
          <Link target="_blank" rel="noopener noreferrer" href="/coach/chvrches-chvrches-campaign" className="rounded-full border-2 border-[#15151A] bg-white px-4 py-2 text-[15px] text-[#15151A] no-underline hover:border-[#2C25FF]">
            <b>CHVRCHES</b> — see how it works mid-campaign
          </Link>
        </footer>}
      </div>
    </main>
  );
}
