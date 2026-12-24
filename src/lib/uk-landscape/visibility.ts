import { NextResponse } from 'next/server';

/** UK Landscape is hidden: the page, its data and its download all answer 404.
 * The stored data is kept. To bring it back, set this to true and restore the
 * home page card. It shows consumption figures, so add a login first. */
export const UK_LANDSCAPE_VISIBLE: boolean = false;

/** Returns the response to send while hidden, or null when visible. */
export function refuseWhileHidden(): NextResponse | null {
  return UK_LANDSCAPE_VISIBLE ? null : NextResponse.json({ error: 'Not found' }, { status: 404 });
}
