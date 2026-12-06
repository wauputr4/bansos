self.addEventListener('push', (event) => {
	const data = event.data ? event.data.json() : {};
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
	const url = event.notification.data?.url || '/list/';
	event.waitUntil(clients.openWindow(url));
});
