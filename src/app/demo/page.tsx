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

const out = { target: '_blank', rel: 'noopener noreferrer' } as const;
const step = 'm-0 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#2C25FF]';
const tool = 'm-0 mt-0.5 text-[22px] font-black leading-tight text-[#15151A]';
const desc = 'm-0 mt-1 text-[14px] leading-snug text-[#4A4A55]';
const shot = 'block h-auto w-full rounded-[8px] border border-[#DEDAD0] bg-white';
const cta = 'mt-auto inline-flex w-fit items-center gap-1.5 rounded-[10px] border-2 border-[#15151A] px-3.5 py-1.5 text-[14px] font-bold text-[#15151A] no-underline hover:border-[#2C25FF] hover:text-[#2C25FF]';

function Arrow() {
  return <div aria-hidden className="hidden items-center justify-center lg:flex">
    <div className="h-0 w-0 border-y-[12px] border-l-[18px] border-y-transparent border-l-[#2C25FF]" />
  </div>;
}

/** One screen: look, click, go. Every link opens in a new tab so this page stays put. */
export default function DemoPage() {
  return (
    <main className="flex min-h-screen flex-col bg-[#F6F3EC] px-5 py-5 text-[#15151A] sm:px-8 lg:h-screen lg:overflow-hidden lg:px-10">
      <header className="mx-auto w-full max-w-[1400px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="m-0 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#2C25FF]">VMG YouTube · Watcher + Campaign Coach</p>
          <p className="m-0 text-[12px] font-semibold text-[#6B6A72]">Virgin Music Group</p>
        </div>
        <h1 className="m-0 mt-1 text-[30px] font-black leading-[1.05] tracking-[-0.02em] sm:text-[38px]">From release dates to a YouTube rollout</h1>
        <p className="m-0 mt-1 text-[15px] text-[#4A4A55]">Give more label teams a clear plan for building discovery on YouTube and sustaining it after release.</p>
      </header>

      <div className="mx-auto mt-4 grid w-full max-w-[1400px] min-h-0 flex-1 gap-5 lg:grid-cols-[1fr_auto_1.45fr_auto_1fr] lg:gap-3">
        <section className="flex min-h-0 flex-col gap-3 lg:pt-4">
          <div>
            <p className={step}>1 · See what’s happening</p>
            <h2 className={tool}>Watcher</h2>
            <p className={desc}>Which artist channels are growing, what’s been uploaded and where activity has gone quiet.</p>
          </div>
          <div className="grid gap-1.5">
            <Image className={shot} src="/demo/watcher-kpi.png" alt="Watcher channel health: active, occasional and inactive channels" width={1134} height={252} />
            <Image className={shot} src="/demo/watcher-rows.png" alt="Watcher table of artist channels with trend, activity and formats" width={1132} height={280} />
          </div>
          <Link {...out} href="/growth" className={cta}>Open Watcher →</Link>
        </section>
        <Arrow />
        <section className="flex min-h-0 flex-col rounded-[20px] border-[3px] border-[#2C25FF] bg-[#FBFAF6] p-4 shadow-[0_14px_32px_rgba(44,37,255,0.12)]">
          <p className={step}>2 · Turn dates into a plan</p>
          <h2 className={tool}>Content Planner</h2>
          <div className="mt-2 flex min-h-0 flex-1 flex-col rounded-[14px] bg-[#EEF0FF] p-3.5">
            <h3 className="m-0 text-[17px] font-black leading-snug">Build a YouTube plan from release dates</h3>
            <p className="m-0 mt-1 text-[13.5px] leading-snug">
              Copy the dates below. In Content Planner, pick <b>The Vaccines</b>, name the campaign <b>“Live demo”</b>, paste the dates and click <b>Build Rollout</b>.
            </p>
            <div className="mt-2.5"><CopyDates text={VACCINES_DATES} /></div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link {...out} href="/coach" className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#2C25FF] px-4 py-2 text-[14px] font-bold text-white no-underline hover:bg-[#1F19D6]">
                Open Content Planner →
              </Link>
              <Link {...out} href="/coach/the-vaccines-can-t-kill-a-fire-with-kindness" className="text-[13px] font-semibold text-[#6B6A72] underline decoration-[#C9C4B8] underline-offset-4 hover:text-[#2C25FF]">
                See the finished rollout
              </Link>
            </div>
          </div>
        </section>
        <Arrow />
        <section className="flex min-h-0 flex-col gap-3 lg:pt-4">
          <div>
            <p className={step}>3 · Keep it moving</p>
            <h2 className={tool}>Campaign Coach</h2>
            <p className={desc}>What’s live, what’s due next and where a follow-up is missing.</p>
          </div>
          <ol className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-[13px] font-bold">
            {[['Warm-up', 'done'], ['Singles', 'now'], ['Album week', ''], ['Post-release', '']].map(([name, state]) => (
              <li key={name} className="flex items-center gap-1.5">
                <span aria-hidden className={`h-2.5 w-2.5 rounded-full border-2 ${state === 'now' ? 'border-[#C2410C] bg-[#C2410C]' : state === 'done' ? 'border-[#2C25FF] bg-[#2C25FF]' : 'border-[#C9C4B8]'}`} />
                {name}{state === 'now' && <span className="text-[#C2410C]">· now</span>}
              </li>
            ))}
          </ol>
          <div className="flex gap-3 rounded-[12px] border border-[#DEDAD0] bg-white p-3" aria-label="Example from Campaign Coach: Roses is missing a visualiser">
            <div className="shrink-0">
              <div className="grid aspect-video w-[118px] place-items-center rounded border-2 border-dashed border-[#E3A595] bg-[#FFF6F3] text-[12px] font-bold text-[#9B2C14]">+ Visualiser</div>
              <p className="m-0 mt-0.5 text-[11px] font-semibold text-[#9B2C14]">Missing</p>
            </div>
            <div className="min-w-0">
              <p className="m-0 text-[11px] font-bold text-[#6B6A72]">Follow-up · Roses</p>
              <p className="m-0 mt-1 text-[12px] leading-snug text-[#4A4A55]">Why: it only has a lyric video. Each new format is another way for fans to discover the song.</p>
            </div>
          </div>
          <p className="m-0 border-l-[3px] border-[#2C25FF] pl-2.5 text-[13px] leading-snug text-[#4A4A55]">
            Built around YouTube’s{' '}
            <a {...out} href="https://artists.youtube/resources/multi-format-release-strategy/" className="font-bold text-[#15151A] underline">multi-format release guidance ↗</a>, from warm-up through post-release.
          </p>
          <Link {...out} href="/coach/chvrches-chvrches-campaign" className={cta}>See CHVRCHES mid-campaign →</Link>
        </section>
      </div>
    </main>
  );
}
