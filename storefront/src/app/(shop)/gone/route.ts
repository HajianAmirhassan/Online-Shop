import shopTexts from '@/lib/i18n/defaults.shop.json';

const responseHeaders = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
};

/** Return the status from the handler so a rewrite preserves it in the final HTTP response. */
export function GET() {
  return new Response(`<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, follow">
  <title>${shopTexts['shop.gone-title']}</title>
  <link rel="stylesheet" href="/brand/status.css">
</head>
<body>
  <main>
    <h1>${shopTexts['shop.gone-title']}</h1>
    <p>${shopTexts['shop.gone-text']}</p>
    <nav>
      <a href="/">${shopTexts['shop.not-found-back']}</a>
      <a href="/blog">${shopTexts['shop.blog']}</a>
    </nav>
    <form action="/search" method="get">
      <label for="q">${shopTexts['shop.search-title']}</label>
      <input id="q" name="q" type="search" required maxlength="100">
      <button type="submit">${shopTexts['shop.search-title']}</button>
    </form>
  </main>
</body>
</html>`, { status: 410, headers: responseHeaders });
}

export function HEAD() {
  return new Response(null, { status: 410, headers: responseHeaders });
}
