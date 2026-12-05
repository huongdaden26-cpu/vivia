export const routes = [];
/** Đăng ký route: opts.auth = 'customer' | 'hotel' | 'admin'; opts.perm = (ctx) => boolean */
export function route(method, pattern, handler, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ method, re, keys, handler, opts });
}
export const GET = (p, h, o) => route('GET', p, h, o);
export const POST = (p, h, o) => route('POST', p, h, o);
export const PUT = (p, h, o) => route('PUT', p, h, o);
export const DELETE = (p, h, o) => route('DELETE', p, h, o);
