export const OPEN_HOUR = 10;
export const CLOSE_HOUR = 17;
export const BUSINESS_HOURS_LABEL = '10:00 AM - 5:00 PM';
const SLOT_INTERVAL_MINUTES = 30;
const MIN_LEAD_MINUTES = 45;

function roundUpToSlot(date) {
  const next = new Date(date);
  next.setSeconds(0, 0);

  const minutes = next.getMinutes();
  const remainder = minutes % SLOT_INTERVAL_MINUTES;

  if (remainder !== 0) {
    next.setMinutes(minutes + (SLOT_INTERVAL_MINUTES - remainder));
  }

  return next;
}

function setOpeningTime(date) {
  const next = new Date(date);
  next.setHours(OPEN_HOUR, 0, 0, 0);
  return next;
}

export function isOpenDay(date) {
  return date.getDay() !== 0;
}

export function isRestaurantOpenNow(date = new Date()) {
  if (!isOpenDay(date)) {
    return false;
  }

  const hour = date.getHours();
  return hour >= OPEN_HOUR && hour < CLOSE_HOUR;
}

export function getOrderingAvailability(now = new Date()) {
  const openDay = isOpenDay(now);
  const openNow = isRestaurantOpenNow(now);

  if (openNow) {
    return {
      isOpenDay: true,
      isOpenNow: true,
      requiresScheduling: false,
      reason: null,
      message: `ASAP ordering is available Monday to Saturday, ${BUSINESS_HOURS_LABEL}.`,
    };
  }

  if (!openDay) {
    return {
      isOpenDay: false,
      isOpenNow: false,
      requiresScheduling: true,
      reason: 'closed_day',
      message: `Komis is closed on Sundays. Please schedule your order for Monday to Saturday, ${BUSINESS_HOURS_LABEL}.`,
    };
  }

  if (now.getHours() < OPEN_HOUR) {
    return {
      isOpenDay: true,
      isOpenNow: false,
      requiresScheduling: true,
      reason: 'before_open',
      message: `Komis opens at 10:00 AM. Please schedule your order for later today or another available day.`,
    };
  }

  return {
    isOpenDay: true,
    isOpenNow: false,
    requiresScheduling: true,
    reason: 'after_close',
    message: `Komis closes at 5:00 PM. Please schedule your order for another available slot.`,
  };
}

export function formatScheduleLabel(value) {
  if (!value) return '';

  return new Date(value).toLocaleString('en-GH', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getAvailableScheduleSlots(now = new Date()) {
  const slots = [];
  let cursor = new Date(now.getTime() + MIN_LEAD_MINUTES * 60 * 1000);

  while (slots.length < 12) {
    if (!isOpenDay(cursor)) {
      cursor.setDate(cursor.getDate() + 1);
      cursor = setOpeningTime(cursor);
      continue;
    }

    if (cursor.getHours() < OPEN_HOUR) {
      cursor = setOpeningTime(cursor);
    }

    if (cursor.getHours() >= CLOSE_HOUR) {
      cursor.setDate(cursor.getDate() + 1);
      cursor = setOpeningTime(cursor);
      continue;
    }

    const rounded = roundUpToSlot(cursor);

    if (rounded.getHours() >= CLOSE_HOUR) {
      cursor = new Date(rounded);
      cursor.setDate(cursor.getDate() + 1);
      cursor = setOpeningTime(cursor);
      continue;
    }

    slots.push({
      value: rounded.toISOString(),
      label: formatScheduleLabel(rounded.toISOString()),
    });

    cursor = new Date(rounded.getTime() + SLOT_INTERVAL_MINUTES * 60 * 1000);
  }

  return slots;
}
