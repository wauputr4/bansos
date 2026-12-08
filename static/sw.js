self.addEventListener('push', (event) => {
	let data = {};
	if (event.data) {
		try {
			data = event.data.json();
		} catch {
			data = { body: event.data.text() };
		}
	}
	const title = data.title || 'Bansos Developer Baru!';
	const options = {
		body: data.body || 'Ada promo/kredit gratis baru di bansos.dev. Cek sekarang!',
		icon: '/favicon.ico',
		badge: '/favicon.ico',
		data: { url: data.url || '/list/' }
	};
	event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const rawUrl = event.notification.data?.url || '/list/';
	const targetUrl = new URL(rawUrl, self.location.origin).href;
	event.waitUntil(
		clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
			for (const client of windowClients) {
				if (client.url === targetUrl && 'focus' in client) {
					return client.focus();
				}
			}
			return clients.openWindow(targetUrl);
		})
	);
});
