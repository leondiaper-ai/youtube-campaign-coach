import Link from 'next/link';
import { SectionHead } from '@/components/ui';
import { inDays } from '@/lib/briefingWords';
import '@/components/board.css';
import '@/components/briefing.css';
import { AppHeader, PageTitle } from '@/components/ui/AppHeader';
import { getAllArtists } from '@/lib/marketScope';
import { YOUTUBE_UK_ROSTER } from '@/lib/youtubeUkRoster';
import { getLabelWorkspace, isLabelArtist } from '@/lib/labels';
import { listPartnerSlugs } from '@/lib/youtubeUkPartnerStore';
import { listPlans, loadPlan } from '@/lib/planStore';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Campaigns: Virgin Music UK', robots: { index: false, follow: false } };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const day = (date: string) => Math.floor((Date.parse(date + 'T12:00:00Z') - Date.parse(new Date().toISOString().slice(0,10) + 'T12:00:00Z')) / 86400000);
const dateLabel = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const release = (title: string) => /\b(single|album|ep|release|premiere|music video|official video|launch|out now)\b/i.test(title);
type Plan = NonNullable<Awaited<ReturnType<typeof loadPlan>>>;
type Entry = { plan: Plan; status: 'live' | 'soon' | 'planned'; next: Plan['plan']['events'][number]; upcoming: number; recent: number; daysUntil: number };
function classify(plan: Plan, now: string): Entry | null {
 const events = [...(plan.plan?.events ?? [])].filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.dateISO)).sort((a,b) => a.dateISO.localeCompare(b.dateISO));
 const future = events.filter(e => e.dateISO >= now);
 if (!future.length) return null;
 const past = events.filter(e => e.dateISO < now);
 const next = future[0];
 const daysUntil = day(next.dateISO);
 // Campaign is underway only when a dated release or premiere milestone has passed.
 // Planning meetings, uploads and asset preparation alone do not establish a launch.
 const launched = past.some(e => release(e.title));
 const status = launched ? 'live' : daysUntil <= 14 ? 'soon' : 'planned';
 return { plan, status, next, upcoming: future.length, recent: past.filter(e => day(e.dateISO) >= -30).length, daysUntil };
}
const groups = [
 { status: 'live' as const, title: 'Already under way' },
 { status: 'soon' as const, title: 'Starting soon' },
 { status: 'planned' as const, title: 'Not started yet' },
];
export default async function SharedCoach() {
 const [artists, extra, plans] = await Promise.all([getAllArtists(), listPartnerSlugs().catch(() => [] as string[]), listPlans()]);
 const rosterNames = new Set(YOUTUBE_UK_ROSTER.map(r => norm(r.name)));
 const partisan = getLabelWorkspace('partisan');
 const allowedNames = new Set(artists.filter(a => rosterNames.has(norm(a.name)) || extra.includes(a.slug) || (partisan && isLabelArtist(partisan, a))).map(a => norm(a.name)));
 for (const r of YOUTUBE_UK_ROSTER) allowedNames.add(norm(r.name));
 const full = await Promise.all(plans.filter(p => allowedNames.has(norm(p.artist))).map(p => loadPlan(p.slug)));
 const now = new Date().toISOString().slice(0,10);
 const entries = full.flatMap(p => { const entry = p ? classify(p, now) : null; return entry ? [entry] : []; });
 entries.sort((a,b) => a.daysUntil - b.daysUntil || b.recent - a.recent);
 const of = (status: Entry['status']) => entries.filter(e => e.status === status);
 return <main className="min-h-screen bg-paper text-ink">
  <AppHeader hideAutoLabels workspace="Virgin Music UK" nav={[{href:'/youtube-uk',label:'Channel Health'},{href:'/youtube-uk/coach',label:'Campaigns'}]}/>
  <div className="max-w-[1180px] mx-auto px-6 pb-14">
   <PageTitle title="Campaigns" lede={entries.length ? 'What our UK priority artists have coming up. Open one to see the whole plan.' : 'None of our UK priority artists have dates coming up.'}/>
   {groups.map(group => { const items = of(group.status); return items.length ? <section key={group.status} className="mb-12">
    <SectionHead title={group.title} meta={`${items.length}`}/>
    <ol className="dates">{items.map(({plan,next,daysUntil}) => <li key={plan.slug}>
     <div className="when"><time dateTime={next.dateISO} className="bigtype">{dateLabel(next.dateISO)}</time><small>{inDays(daysUntil)}</small></div>
     <div className="outs"><Link href={`/coach/${encodeURIComponent(plan.slug)}?partner=youtube-uk`}><div><b>{plan.artist}</b><span>{next.title}</span></div><em>See the plan</em></Link></div>
    </li>)}</ol>
   </section> : null; })}
   {entries.length > 0 && <p className="text-[14px] text-[#5d574e] max-w-[64ch]">These come from the dates in each plan. “Already under way” means something from the campaign is out, and “Starting soon” means the first date is within two weeks.</p>}
  </div>
 </main>;
}
