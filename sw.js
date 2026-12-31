/* Cache-first over the whole app, every game included; bump CACHE to ship an update. */
const CACHE = 'gameslop-v27';
const FILES = [
  '.', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'suguru/', 'suguru/index.html', 'suguru/icon-192.png', 'suguru/icon-512.png',
  'crowd/', 'crowd/index.html', 'crowd/icon-192.png', 'crowd/icon-512.png',
  'gems/', 'gems/index.html', 'gems/icon-192.png', 'gems/icon-512.png',
  'blocks/', 'blocks/index.html', 'blocks/icon-192.png', 'blocks/icon-512.png',
  'bubbles/', 'bubbles/index.html', 'bubbles/icon-192.png', 'bubbles/icon-512.png',
  'minesweeper/', 'minesweeper/index.html', 'minesweeper/icon-192.png', 'minesweeper/icon-512.png',
  'pipes/', 'pipes/index.html', 'pipes/icon-192.png', 'pipes/icon-512.png',
  'takuzu/', 'takuzu/index.html', 'takuzu/icon-192.png', 'takuzu/icon-512.png',
  'breakout/', 'breakout/index.html', 'breakout/icon-192.png', 'breakout/icon-512.png',
  '2048/', '2048/index.html', '2048/icon-192.png', '2048/icon-512.png',
  'stars/', 'stars/index.html', 'stars/icon-192.png', 'stars/icon-512.png',
  'invaders/', 'invaders/index.html', 'invaders/icon-192.png', 'invaders/icon-512.png',
  'flappy/', 'flappy/index.html', 'flappy/icon-192.png', 'flappy/icon-512.png',
  'nonogram/', 'nonogram/index.html', 'nonogram/icon-192.png', 'nonogram/icon-512.png',
  'freecell/', 'freecell/index.html', 'freecell/icon-192.png', 'freecell/icon-512.png',
  'yahtzee/', 'yahtzee/index.html', 'yahtzee/icon-192.png', 'yahtzee/icon-512.png',
  'tents/', 'tents/index.html', 'tents/icon-192.png', 'tents/icon-512.png',
  'kuromasu/', 'kuromasu/index.html', 'kuromasu/icon-192.png', 'kuromasu/icon-512.png',
  'mastermind/', 'mastermind/index.html', 'mastermind/icon-192.png', 'mastermind/icon-512.png',
  'blackbox/', 'blackbox/index.html', 'blackbox/icon-192.png', 'blackbox/icon-512.png',
  'solitaire/', 'solitaire/index.html', 'solitaire/icon-192.png', 'solitaire/icon-512.png',
  'shikaku/', 'shikaku/index.html', 'shikaku/icon-192.png', 'shikaku/icon-512.png',
  'bridges/', 'bridges/index.html', 'bridges/icon-192.png', 'bridges/icon-512.png',
  'lightsup/', 'lightsup/index.html', 'lightsup/icon-192.png', 'lightsup/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'version') {
    event.source.postMessage(CACHE);
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((hit) => hit || fetch(event.request))
  );
});
