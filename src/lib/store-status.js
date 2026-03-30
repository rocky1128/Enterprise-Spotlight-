export function getStoreStatusSnapshot(date = new Date()) {
  const day = date.getDay();
  const hour = date.getHours();
  const minute = date.getMinutes();
  const time = hour + minute / 60;

  if (day === 0) {
    return { isOpen: false, message: 'Back Monday at 10:00 AM' };
  }

  if (time < 10) {
    return { isOpen: false, message: 'Back today at 10:00 AM' };
  }

  if (time >= 17) {
    if (day === 6) {
      return { isOpen: false, message: 'Back Monday at 10:00 AM' };
    }

    return { isOpen: false, message: 'Back tomorrow at 10:00 AM' };
  }

  return { isOpen: true, message: 'Order and enjoy!' };
}
