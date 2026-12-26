import type { LandingModel } from './landingModel';

/** Three things worth asking today, about this campaign. */
export function askIdeas(model: Pick<LandingModel, 'completed' | 'nextMoment' | 'leading'>): string[] {
  if (model.completed) return ['What did we learn for next time?', 'What should we post now it’s over?', 'Write a wrap-up for the team'];
  return [
    model.nextMoment ? 'What Shorts should we make before the next release?' : 'What should we post this week?',
    model.leading ? 'What’s working best, and what should we do with it?' : 'What’s the first thing to fix?',
    'Write this week’s update for the team',
  ];
}
