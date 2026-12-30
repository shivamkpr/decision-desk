'use strict';

// A service worker cannot read localStorage. Share only the dates and counts it needs to alert.
const DeskAlerts = (() => {
  const tag = 'decision-desk-daily';
  const cache = 'decision-desk-alerts-v1';
  const key = desk => './desk-alert-counts-' + desk;
  const desks = ['own', 'sample'];

  async function read() {
    const entries = {};
    for (const desk of desks) {
      const response = await caches.match(key(desk), { cacheName: cache });
      if (response) entries[desk] = await response.json();
    }
    return entries;
  }

  // Revoking one schedule must not require reading or replacing the other desk's claim.
  async function remove(desk) {
    const bucket = await caches.open(cache);
    await bucket.delete(key(desk));
  }

  async function store(entries) {
    if (!Object.keys(entries).length) return caches.delete(cache);
    const bucket = await caches.open(cache);
    for (const desk of desks) {
      if (entries[desk]) await bucket.put(key(desk), new Response(JSON.stringify(entries[desk])));
      else await bucket.delete(key(desk));
    }
  }

  function enabled(state) {
    return desks.some(desk => state.reminders?.[desk]?.background);
  }

  function supported() {
    return location.protocol !== 'file:' && window.isSecureContext && !!navigator.locks &&
      !!navigator.serviceWorker && !!window.caches && !!window.ServiceWorkerRegistration &&
      'periodicSync' in ServiceWorkerRegistration.prototype;
  }

  async function start() {
    // A failed install can leave serviceWorker.ready pending. Don't hold the desk lock indefinitely.
    let timer;
    try {
      const ready = navigator.serviceWorker.register('./background.js')
        .then(worker => worker.active ? worker : navigator.serviceWorker.ready);
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Background worker unavailable')), 8000);
      });
      const registration = await Promise.race([ready, timeout]);
      await registration.periodicSync.register(tag, { minInterval: 12 * 60 * 60 * 1000 });
    } finally {
      clearTimeout(timer);
    }
  }

  async function stop() {
    try {
      await store({});
    } finally {
      const registration = await navigator.serviceWorker?.getRegistration('./');
      await registration?.periodicSync?.unregister(tag);
    }
  }

  function snapshot(state, reminders) {
    const entries = {};
    for (const desk of desks) {
      const setting = state.reminders?.[desk];
      if (setting?.background && reminders.validTime(setting.time)) {
        entries[desk] = { time: setting.time, last: setting.last, days: reminders.counts(state[desk]) };
      }
    }
    return entries;
  }

  function show(registration, desk, date, body) {
    return registration.showNotification(desk === 'sample' ? 'Decision Desk · Kiln Club demo' : 'Decision Desk · My desk', {
      body, tag: 'decision-desk-' + desk + '-' + date, data: { desk }
    });
  }

  async function deliver(registration, now) {
    const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    const entries = await read();
    for (const desk of desks) {
      const entry = entries[desk];
      if (!entry || entry.last === today || now.toTimeString().slice(0, 5) < entry.time) continue;
      const total = entry.days.reduce((sum, day) => sum + (day.date <= today ? day.count : 0), 0);
      if (!total) continue;
      await show(registration, desk, today,
        total + (total === 1 ? ' item needs' : ' items need') + ' attention. Open Today for details.');
      entry.last = today;
      await store(entries);
    }
  }

  return { tag, read, store, remove, enabled, supported, start, stop, snapshot, show, deliver };
})();

if (typeof ServiceWorkerGlobalScope !== 'undefined' && self instanceof ServiceWorkerGlobalScope) {
  self.addEventListener('periodicsync', event => {
    if (event.tag === DeskAlerts.tag) {
      event.waitUntil(navigator.locks.request('decision-desk:v1', () => DeskAlerts.deliver(self.registration, new Date())));
    }
  });
  self.addEventListener('notificationclick', event => {
    event.notification.close();
    const desk = event.notification.data?.desk === 'sample' ? 'sample' : 'own';
    event.waitUntil(self.clients.openWindow(new URL('./#today-' + desk, self.registration.scope).href));
  });
}

if (typeof module !== 'undefined') module.exports = DeskAlerts;
