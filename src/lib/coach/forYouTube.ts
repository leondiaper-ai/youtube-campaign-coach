import type { LandingModel } from './landingModel';

/**
 * A plan as YouTube reads it: what's coming, what's planned, what's out and how it's doing.
 * Our notes to ourselves (what's late, what's missing, what to chase) are taken out here, before
 * the page is built, so they aren't sent and then hidden. The team's own share link keeps them.
 */
export function forYouTube(model: LandingModel): LandingModel {
  return {
    ...model,
    health: '', healthDetail: '', coverage: '', actions: [], metrics: [],
    // How one song compares with the last, and our weekly Shorts pace against the plan, are for us.
    launch: null, figures: model.figures.filter(figure => !figure.label.startsWith('Channel Shorts')),
    deepDive: undefined, channelHome: undefined, historical: [],
    timeline: model.timeline.map(({ note: _note, ...item }) => ({
      ...item,
      // One that's set is good news. One that isn't is for us.
      premiere: item.premiere?.state === 'set' ? { ...item.premiere, off: undefined } : undefined,
      phases: item.phases
        .map(({ action: _action, note: _phaseNote, ...phase }) => ({ ...phase, guidance: '' }))
        .filter(phase => phase.uploads.length || phase.channelUploads?.length),
    })),
  };
}
