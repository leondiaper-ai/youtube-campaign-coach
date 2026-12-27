'use client';
import { auditNumber as n, type ChannelAudit } from '@/lib/channelAudit';

const day=(iso:string)=>new Date(iso.slice(0,10)).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});

export default function ChannelAuditIntel({audit:a}:{audit:ChannelAudit}) {
  const i=a.intel, activity=i.activity;
  const max=Math.max(1,...i.months.map(m=>m.videos+m.shorts+m.audio));
  const rate=(v:number|null)=>v==null?'Unavailable':v.toFixed(2)+'%';
  return <section aria-labelledby={'intel-'+a.slug} className="space-y-5">
    <div className="rounded-xl bg-[#fffdf8] p-5 sm:p-6">
      <div className="flex justify-between gap-3 flex-wrap text-[13px] font-bold text-[#5d574e]"><span className="text-[#5d574e]">In short</span><span>{day(i.window.from)} to {day(i.window.to)}</span></div>
      <h3 id={'intel-'+a.slug} className="bigtype text-[clamp(2rem,4.4vw,3.1rem)] leading-[.95] mt-3 max-w-[32ch]">{i.headline}</h3>
      <p className="text-[15px] text-[#5d574e] leading-relaxed mt-3 max-w-[90ch]">{i.read}</p>
      {i.coverageWarning && <p className="text-[14px] font-semibold mt-3 border-l-4 border-[var(--lit)] pl-3">{i.coverageWarning}</p>}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-line pt-4 mt-5">
        {[['Uploads found',activity.uploads],['Shorts identified',activity.shorts],['Release audio',activity.audio],['Views on these uploads',activity.views]].map(([label,v])=><div key={String(label)}><div className="bigtype text-[2.6rem] leading-[.9]">{n(v as number)}</div><p className="text-[13px] text-[#5d574e] mt-1">{label}</p></div>)}
      </div>
      <p className="text-[13px] text-[#5d574e] mt-3">Six-month upload cohort · lifetime view counts · includes release audio from the stated sources</p>
      {i.reviewedReleases && <p className="text-[13px] text-[#5d574e] mt-2"><a className="underline" href={i.reviewedReleases.sourceUrl} target="_blank" rel="noreferrer">Includes reviewed artist Releases ↗</a> · source checked {i.reviewedReleases.checkedAt}</p>}
    </div>
    {!!i.proof.length && <div><h4 className="bigtype text-[1.9rem] leading-none mb-4">Where people respond</h4><div className="grid sm:grid-cols-2 gap-3">{i.proof.map(v=><article key={v.id} className="rounded-xl bg-[#fffdf8] overflow-hidden">
      <a href={'https://www.youtube.com/watch?v='+v.id} target="_blank" rel="noreferrer" className="flex gap-3 p-4 items-start"><img src={'https://i.ytimg.com/vi/'+v.id+'/mqdefault.jpg'} width={120} height={68} alt="" className="w-24 sm:w-28 aspect-video object-cover rounded bg-black/5 shrink-0" onError={e=>{e.currentTarget.style.visibility='hidden';}}/><div className="min-w-0"><p className="text-[14px] text-[#5d574e]">{v.format}, {day(v.publishedAt)}{v.older?' · older example':''}</p><h5 className="font-bold text-[15px] leading-snug mt-1 line-clamp-2">{v.title} ↗</h5></div></a>
      <div className="grid grid-cols-3 gap-2 px-4 pb-4">{[['Views',v.views],['Likes',v.likes],['Comments',v.comments]].map(([label,value])=><div key={String(label)}><b className="text-xl">{value==null?'—':n(value as number)}</b><p className="text-[13px] text-[#5d574e] mt-1">{label}</p></div>)}</div>
    </article>)}</div><p className="text-[13px] text-[#5d574e] mt-2">Lifetime counts on named uploads · comments measure participation, not sentiment or loyalty · — = not reported</p></div>}
    <div className="rounded-lg p-4 sm:p-5" style={{background:'#fffdf8'}}>
      <div className="flex justify-between items-baseline gap-3"><h4 className="bigtype text-[1.9rem] leading-none">The publishing rhythm</h4>{i.window.reliable && <span className="text-[14px] text-[#5d574e]">{activity.activeWeeks}/{activity.totalWeeks} complete weeks active</span>}</div>
      <div className="flex items-end gap-3 h-24 mt-4" role="img" aria-label={'Monthly uploads found: '+i.months.map(m=>`${m.label} ${m.videos} videos, ${m.shorts} Shorts, ${m.audio} release audio`).join('; ')}>{i.months.map(m=><div key={m.month} className="flex-1 flex flex-col justify-end h-full min-w-0" title={`${m.month}: ${m.videos} videos, ${m.shorts} Shorts, ${m.audio} release audio${m.partial?' · partial month':''}`}><span className="text-[14px] font-bold mb-1">{m.videos+m.shorts+m.audio}</span><div style={{height:((m.videos+m.shorts+m.audio)/max*62)||2}} className="flex flex-col-reverse rounded-sm overflow-hidden bg-black/10"><div style={{height:(m.videos/max*62),background:'color-mix(in srgb,var(--lit) 84%,#111)'}}/><div style={{height:(m.shorts/max*62),background:'#111'}}/><div style={{height:(m.audio/max*62),background:'#b3aa99'}}/></div><span className="text-[13px] text-[#5d574e] mt-2">{m.label}{m.partial?'*':''}</span></div>)}</div>
      <p className="text-[13px] text-[#5d574e] mt-3"><span style={{color:'color-mix(in srgb,var(--lit) 84%,#111)'}}>■ Videos</span> · <span style={{color:'#111'}}>■ Shorts</span> · <span style={{color:'#b3aa99'}}>■ Release audio</span> · *Partial month{!i.window.reliable?' · Counts found; coverage is limited':''}</p>
    </div>
    {!!i.next.length && <div><h4 className="bigtype text-[1.9rem] leading-none mb-4">What to do with this</h4><div className="grid sm:grid-cols-2 gap-4">{i.next.map((p,index)=><article key={p.title} className="border-l-4 border-[var(--lit)] pl-4"><p className="text-[13px] font-bold text-[#5d574e]">0{index+1}</p><h5 className="font-bold text-[15px] mt-1">{p.title}</h5><p className="text-[14px] text-[#5d574e] leading-relaxed mt-2">{p.evidence}</p><p className="text-[15px] leading-relaxed mt-2">{p.action}</p></article>)}</div></div>}
    {i.context && <p className="text-[14px] font-semibold border-t border-line pt-4">{i.context}</p>}
    <details className="border-t border-line pt-4 text-[14px] text-[#5d574e]"><summary className="font-bold cursor-pointer">Engagement, growth & evidence notes</summary><div className="space-y-3 mt-4">
      <p>{i.window.note}</p>{i.reviewedReleases && <p>{i.reviewedReleases.videoCount} additional release uploads across all dates come from the stated reviewed source. Only releases inside the six-month window count in the headline.</p>}<p>{i.engagement.note}</p>
      <p><b className="text-ink">{rate(i.engagement.rate)}</b> weighted interaction rate · both counters available on {i.engagement.measuredUploads}/{activity.uploads} uploads · {n(i.engagement.views)} views in that denominator</p>
      {!!i.formats.length && <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr><th className="py-2 pr-3">Format</th><th className="pr-3">Uploads</th><th className="pr-3">Views</th><th className="pr-3">Rate</th><th>Measured uploads</th></tr></thead><tbody>{i.formats.map(f=><tr key={f.key} className="border-t border-line"><td className="py-2 pr-3">{f.name}</td><td>{f.uploads}</td><td>{n(f.views)}</td><td>{rate(f.rate)}</td><td>{f.measuredUploads}/{f.uploads}</td></tr>)}</tbody></table></div>}
      <p>{i.movement??'A reliable recent channel-growth comparison is not available. No growth or subscriber attribution is inferred.'}</p>
      <p>Source: cached YouTube Data API uploads and channel history. Linked videos returned in the artist playlist are included; external collaborations are excluded. Reviewed release sources are included where stated above; this is not an exhaustive or automatically discovered Releases/Topic inventory. Third-party appearances are not fully verified. A scanned playlist is not a complete inventory of every artist release on YouTube.</p>
    </div></details>
  </section>;
}
