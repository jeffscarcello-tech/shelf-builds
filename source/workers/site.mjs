// Public "about" page for SagaPulse. Static: no database, no secrets, no outside requests.
const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><clipPath id="r"><rect width="512" height="512" rx="112"/></clipPath></defs>
<g clip-path="url(#r)"><rect width="256" height="512" fill="#17402f"/><rect x="256" width="256" height="512" fill="#14213f"/></g>
<path d="M256 162C216 134 158 128 96 138V366C158 356 216 362 256 390Z" fill="#f4ead2"/>
<path d="M256 162C296 134 354 128 416 138V366C354 356 296 362 256 390Z" fill="#d8493c"/>
<g fill="#14213f"><rect x="380" y="158" width="20" height="24" rx="5"/><rect x="380" y="200" width="20" height="24" rx="5"/><rect x="380" y="284" width="20" height="24" rx="5"/><rect x="380" y="322" width="20" height="24" rx="5"/></g>
<g stroke="#c9b98f" stroke-width="9" stroke-linecap="round"><path d="M126 176Q176 172 222 188M126 208Q176 204 222 220M126 318Q176 314 222 330"/></g>
<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M80 264H186L216 200L262 330L298 224L322 264H432" stroke="#101a2c" stroke-width="40"/><path d="M80 264H186L216 200L262 330L298 224L322 264H432" stroke="#f0ab3f" stroke-width="22"/></g></svg>`;
const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>SagaPulse: books and movies, series by series</title><meta name="description" content="A private, non-commercial app for a family to track the books they read and the movies they watch.">
<meta name="robots" content="noindex"><link rel="icon" href="/icon.svg" type="image/svg+xml">
<style>:root{color-scheme:light dark;--bg:#f7f0df;--card:#fffaf0;--line:#d9caa6;--tx:#1f2a22;--dim:#5a5f4c}
@media(prefers-color-scheme:dark){:root{--bg:#10201a;--card:#182c24;--line:#315041;--tx:#f4ead2;--dim:#b9c4ae}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:17px/1.55 system-ui,-apple-system,sans-serif}
main{max-width:620px;margin:0 auto;padding:calc(36px + env(safe-area-inset-top)) max(20px,env(safe-area-inset-right)) calc(36px + env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left))}
header{text-align:center}header img{width:104px;height:104px}h1{margin:12px 0 4px;font-size:34px}header p{margin:0 0 24px;color:var(--dim)}
section{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 20px;margin:0 0 14px}h2{font-size:19px;margin:0 0 8px}section p,ul{margin:0}ul{padding-left:20px}
footer{color:var(--dim);font-size:14px;text-align:center;margin-top:22px}</style></head><body><main>
<header><img src="/icon.svg" alt=""><h1>SagaPulse</h1><p>Books and movies, series by series</p></header>
<section><h2>What it is</h2><p>A private app for a family to keep track of the books they read and the movies they watch, and to see what comes next in each series. It is being built now and is not open to the public.</p></section>
<section><h2>What it will do</h2><ul><li>Check off each book or movie in a series, in order</li><li>Show what is next and what is still coming</li><li>Tag and rate books and movies</li></ul></section>
<section><h2>Personal and non-commercial</h2><p>SagaPulse is free, has no ads and sells nothing. Each family's library is private.</p></section>
<section><h2>Where the information comes from</h2><p>Book details are planned to come from Hardcover and Open Library, and movie details from TMDB. This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.</p></section>
<footer>SagaPulse is in development.</footer></main></body></html>`;
export default {
  async fetch(req) {
    const p = new URL(req.url).pathname;
    const h = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'public, max-age=300' };
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Not allowed', { status: 405, headers: h });
    if (p === '/icon.svg') return new Response(ICON, { headers: { ...h, 'content-type': 'image/svg+xml' } });
    if (p !== '/') return new Response('Not found', { status: 404, headers: h });
    return new Response(PAGE, { headers: { ...h, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
  },
};
