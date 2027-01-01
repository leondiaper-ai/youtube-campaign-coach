import type { Instrumentation } from 'next';

/** Called by Next whenever a page or route throws. We keep the page's pattern, such as /watcher/[slug], and a count. */
export const onRequestError: Instrumentation.onRequestError = async (_error, _request, context) => {
  const [{ broke }, { toolOf }] = await Promise.all([import('./lib/usageBroke'), import('./lib/usage')]);
  const path = context.routePath.replace(/\/(page|route)$/, '') || '/';
  await broke(toolOf(path), path);
};
