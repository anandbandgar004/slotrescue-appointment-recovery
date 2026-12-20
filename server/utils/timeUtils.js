import env from '../config/env.js';

const resolveSafeTimeZone = (timeZone) => {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return timeZone;
  } catch {
    return 'UTC';
  }
};

/**
 * Compute timezone offset in milliseconds for a given UTC Date in an IANA timezone.
 */
const getTimezoneOffsetMs = (utcDate, timeZone) => {
  const safeTz = resolveSafeTimeZone(timeZone);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(utcDate);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;

  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(hour),
    Number(map.minute),
    Number(map.second)
  );

  return asUtc - utcDate.getTime();
};

/**
 * Convert clinic-local YYYY-MM-DD and HH:mm into a UTC Date.
 */
export const clinicLocalToUtc = (dateStr, hhmmStr, timeZone = env.CLINIC_TIMEZONE) => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = hhmmStr.split(':').map(Number);

  const guessUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));
  const offset1 = getTimezoneOffsetMs(guessUtc, timeZone);
  const adjusted = new Date(guessUtc.getTime() - offset1);
  // Second pass handles DST boundary transitions accurately
  const offset2 = getTimezoneOffsetMs(adjusted, timeZone);
  return new Date(guessUtc.getTime() - offset2);
};

/**
 * Format a UTC Date into clinic-local YYYY-MM-DD and HH:mm strings.
 */
export const utcToClinicLocal = (utcDate, timeZone = env.CLINIC_TIMEZONE) => {
  const safeTz = resolveSafeTimeZone(timeZone);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(utcDate);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;

  return {
    date: `${map.year}-${map.month}-${map.day}`,
    hhmm: `${hour}:${map.minute}`,
  };
};

/**
 * Convert HH:mm string to total minutes from midnight.
 */
export const hhmmToMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Convert minutes from midnight (0..1439) to HH:mm string.
 */
export const minutesToHhmm = (totalMinutes) => {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};
