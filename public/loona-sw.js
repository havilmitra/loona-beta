self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("push", (event) => {
  const payload = event.data?.json() || {};
  const forecast = payload.kind === "forecast";
  event.waitUntil(
    self.registration.showNotification(
      payload.test
        ? "Loona · Test"
        : forecast
          ? "Loona · Daily forecast"
          : "Loona · Daily check-in",
      {
        body: payload.body,
        icon: "/loona-192.png",
        tag: payload.test
          ? "loona-test"
          : forecast
            ? "loona-forecast"
            : "loona-check-in",
        data: { forecast },
      },
    ),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.openWindow(
      event.notification.data?.forecast ? "/" : "/#check-in",
    ),
  );
});
