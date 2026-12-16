# تحديث الموقع

1. عدّلي المباريات في data/matches.json (kickoff بصيغة UTC، تنتهي بـ Z)
2. شغّلي:  node build.js        (أو SITE_TZ=Africa/Casablanca node build.js)
3. ارفعي المجلد إلى Cloudflare Pages

Cloudflare Pages مع GitHub: Build command = node build.js ، Output directory = .
