// Service worker de Web Push. El payload lo arma `send_web` en
// `app/modules/notifications/sender.py`.

self.addEventListener("push", (event) => {
  if (!event.data) return;
  const { title, body, ticket_id: ticketId } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, { body, data: { ticketId } }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = `/tickets/${event.notification.data.ticketId}`;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const [existing] = windows;
      if (!existing) {
        await self.clients.openWindow(url);
        return;
      }
      await existing.focus();
      await existing.navigate(url);
    })(),
  );
});
