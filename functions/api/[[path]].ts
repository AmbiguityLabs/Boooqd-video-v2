import { handleApiProxy, type ProxyEnv } from '../../proxy/boooqd-api-proxy.ts';

/**
 * Cloudflare Pages Function drop-in for BookvoidBd (`functions/api/[[path]].ts`).
 * Requires Service Binding `API_WORKER` -> Worker `e` (production) and secret `PRIVATE_ACCESS_KEY`.
 */
export const onRequest = (context: { request: Request; env: ProxyEnv }): Promise<Response> => {
  return handleApiProxy(context.request, context.env);
};
