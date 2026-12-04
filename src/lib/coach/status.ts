import { coachUploadFormat } from './assetFormat';
import type { GeneratedPlan } from '../planEngine';
import type { CoachEvidence, TrackRoadmap } from './roadmap';
import { viewsAtAge, type VideoSeries } from '../videoSnapshots';
import { RULES_VERSION, type FanQuote } from '../intelligence/fanResponse';
import { campaignPerformanceFor, toCampaignUploads } from '../intelligence/campaignWindow';

export type LaunchComparison = {
  priorTrack:string; ageDays:number; changePct:number;
  currentViews:number; priorViews:number; firstDayChangePct:number|null;
  partial:boolean;
};

export type CoachStatus = {
  completed: boolean;
  fresh: boolean;
  launchVideoId: string | null;
  metrics: {views:number|null;assets:number;shorts:number;longform:number;start:string}|null;
  shortsRead: {weekly:number;count:number};
  launchComparison?: LaunchComparison|null;
  audience: {tone:string;theme:string|null;comments:number;assets:number;date:string;quotes:Pick<FanQuote,'text'|'likes'|'videoId'|'source'>[]}|null;
};
const DAY=86400000;
/** Campaign measurements and source-backed evidence shared by Coach. */
export function buildCoachStatus({plan,evidence,tracks,campaignStartDate,postAlbumEnd,now=Date.now(),series={}}:{
  plan:GeneratedPlan;evidence:CoachEvidence;tracks:TrackRoadmap[];campaignStartDate?:string;
  postAlbumEnd?: string; now?:number;series?:Record<string,VideoSeries>;
}):CoachStatus {
  const today=new Date(now).toISOString().slice(0,10);
  const fresh=!!evidence.audit.dataAt && now-Date.parse(evidence.audit.dataAt)<=3*DAY && Date.parse(evidence.audit.dataAt)<=now+DAY;
  const inventory=evidence.uploads.filter(u=>!u.isCollab&&u.live!=='upcoming'&&Date.parse(u.publishedAt)<=now);
  // A saved Coach timeline defines this campaign, not the channel's previous era.
  const timelineDates=plan.events.map(e=>e.dateISO).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d)));
  const lastTimelineDate=timelineDates.slice().sort().pop()??null;
  // A transparent 28-day wrap-up after the final saved moment. New channel
  // uploads do not extend a campaign; editing the timeline reopens it.
  const end = lastTimelineDate ? Date.parse(lastTimelineDate) + 29 * DAY : null;
  const albumEnd = postAlbumEnd ? Date.parse(postAlbumEnd) + DAY : 0;
  const completed = end !== null && now >= Math.max(end, albumEnd);
  const matchedDates=tracks.flatMap(t=>t.actions.filter(a=>a.video&&!a.scheduled).map(a=>a.video!.date));
  const start=[...timelineDates,...matchedDates].sort()[0]??campaignStartDate;
  const campaignInventory=start?inventory.filter(u=>u.publishedAt.slice(0,10)>=start):[];
  const long=campaignInventory.filter(u=>toCampaignUploads([u])[0].kind!=='short').sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
  const actual=(t:TrackRoadmap)=>t.actions.filter(a=>a.video&&a.role==='launch');
  const focus = tracks.filter(t => actual(t).length).sort((a, b) =>
    actual(b)[0].video!.date.localeCompare(actual(a)[0].video!.date))[0];
  const anchor = focus && actual(focus)[0];
  const u = anchor && inventory.find(u => u.id === anchor.video!.id);
  const metrics=start?campaignPerformanceFor({uploads:campaignInventory,statedAt:start,statedBy:'Coach timeline and matched campaign uploads',now}):null;
  const shortWindow=inventory.filter(u=>Date.parse(u.publishedAt)>=now-28*DAY && coachUploadFormat(u)==='short');
  const shortsRead={weekly:Math.round(shortWindow.length/4*10)/10,count:shortWindow.length};
  let launchComparison:LaunchComparison|null=null;
  const currentSeries=u?series[u.id]:undefined;
  const latestObservation=currentSeries?.observations.filter(o=>o.ts<=today).slice().sort((a,b)=>a.ts.localeCompare(b.ts)).pop();
  const comparisonAge=latestObservation&&currentSeries?.publishedAt?Math.round((Date.parse(latestObservation.ts+'T12:00:00Z')-Date.parse(currentSeries.publishedAt))/DAY):null;
  if(anchor&&u&&comparisonAge!==null&&comparisonAge>=1&&comparisonAge<=28&&latestObservation&&now-Date.parse(latestObservation.ts+'T12:00:00Z')<=3*DAY){
    const priorReleaseIds=new Set(tracks.filter(t=>t.id!==focus?.id).flatMap(t=>actual(t).map(a=>a.video!.id)));
    const priorSame=long.find(v=>priorReleaseIds.has(v.id)&&Date.parse(v.publishedAt)<Date.parse(u.publishedAt)&&coachUploadFormat(v)===coachUploadFormat(u));
    const currentDay=viewsAtAge(series[u.id]??null,comparisonAge,0);
    const priorDay=priorSame?viewsAtAge(series[priorSame.id]??null,comparisonAge,0):null;
    if(currentDay&&priorDay&&priorDay.views>0){
      const change=Math.round((currentDay.views/priorDay.views-1)*100);
      const priorTrack=tracks.find(t=>t.actions.some(a=>a.video?.id===priorSame!.id))?.name??'previous video';
      const firstCurrent=viewsAtAge(series[u.id]??null,1,0);
      const firstPrior=priorSame?viewsAtAge(series[priorSame.id]??null,1,0):null;
      const firstChange=firstCurrent&&firstPrior&&firstPrior.views>0?Math.round((firstCurrent.views/firstPrior.views-1)*100):null;
      launchComparison={priorTrack,ageDays:comparisonAge,changePct:change,currentViews:currentDay.views,priorViews:priorDay.views,firstDayChangePct:firstChange,partial:latestObservation.ts===today};

    }
  }
  const fr=evidence.fanResponse;
  const sampledIds=fr?.evidence?.assetsSampled?.map(a=>a.videoId)??[];
  const focusIds=new Set(focus?.actions.filter(a=>a.video&&!a.scheduled).map(a=>a.video!.id)??[]);
  const audience=fr&&fr.rulesVersion===RULES_VERSION&&Date.parse(fr.computedAt)<=now&&now-Date.parse(fr.computedAt)<=7*DAY&&fr.confidence!=='low'&&fr.gates?.volume&&fr.gates?.freshness&&sampledIds.some(id=>focusIds.has(id))?{
    tone:({overwhelmingly_positive:'Very positive',mostly_positive:'Mostly positive',mixed:'Mixed',negative:'Negative'} as const)[fr.tone],
    theme:fr.dominantTheme?({return:'The return',song:'The song',visual:'The visuals',live:'Live performance',nostalgia:'Catalogue memories',anticipation:'What comes next',surprise:'Surprise',member:'Band members'} as const)[fr.dominantTheme]:null,
    quotes:fr.display ? Array.from(new Map([...(fr.quote?[fr.quote]:[]),...(fr.candidateQuotes??[])].filter(q=>focusIds.has(q.videoId)&&sampledIds.includes(q.videoId)).map(q=>[q.videoId+q.text,q])).values()).slice(0,2).map(q=>({text:q.text,likes:q.likes,videoId:q.videoId,source:fr.evidence.assetsSampled.find(a=>a.videoId===q.videoId)?.title??q.source})) : [],
    comments:fr.evidence.commentsRetrieved,assets:sampledIds.length,date:fr.computedAt.slice(0,10)
  }:null;
  return {
    completed, fresh, launchVideoId: u?.id ?? null, launchComparison, audience, shortsRead,
    metrics: metrics ? {views:metrics.views,assets:metrics.assets,shorts:metrics.shorts,longform:metrics.longForm,start:metrics.start.at} : null,
  };
}
