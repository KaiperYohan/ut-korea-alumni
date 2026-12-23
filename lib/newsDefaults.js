// The tab the news page opens on. Shared by the server render (app/news/page.js)
// and the client list (app/news/NewsClient.js); a value exported from a
// 'use client' file can't be read on the server, so it lives here.
export const DEFAULT_NEWS_CATEGORY = 'utaka_news'
