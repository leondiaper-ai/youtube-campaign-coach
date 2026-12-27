import type { CSSProperties } from 'react';

/* The same lights the rest of the site uses, one after another, so a row of doors isn't all one colour. */
const GLOWS = [['#ff3b2f', '#ff9a4d'], ['#2f7bff', '#4fe0c8'], ['#ff2f7e', '#ffa24a'], ['#12a5a0', '#a6e85c'], ['#8b5cff', '#ff7fb6'], ['#e08a00', '#ff6a4d']];
export const glow = (i: number) => ({ '--lit': GLOWS[i % GLOWS.length][0], '--lift': GLOWS[i % GLOWS.length][1] }) as CSSProperties;
