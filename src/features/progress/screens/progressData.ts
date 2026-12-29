export const PAGE_SIZE = 30;
export const PERIODS = [
  { label: "7 dias", buckets: 7, days: 1 },
  { label: "4 semanas", buckets: 4, days: 7 },
  { label: "12 semanas", buckets: 12, days: 7 },
] as const;

// Início do dia local, \`ago\` dias atrás.
export const dayStart = (ago: number, now = new Date()) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago).getTime();

export const countBetween = (times: number[], from: number, to: number) =>
  times.filter((t) => t >= from && t < to).length;

export function summarize(times: number[], buckets: number, days: number, now = new Date()) {
  const total = buckets * days;
  // Com a página cheia, pode haver sessões mais antigas que não vieram.
  const covers = (from: number) => times.length < PAGE_SIZE || Math.min(...times) < from;
  const start = dayStart(total - 1, now);
  const previousStart = dayStart(2 * total - 1, now);
  const current = countBetween(times, start, dayStart(-1, now));
  const previous = countBetween(times, previousStart, start);
  return {
    current,
    complete: covers(start),
    delta: covers(previousStart) && previous > 0 ? current - previous : null,
    bars: Array.from({ length: buckets }, (_, i) => {
      const from = dayStart((buckets - i) * days - 1, now);
      return { from, count: countBetween(times, from, dayStart((buckets - i - 1) * days - 1, now)) };
    }),
  };
}

export function weekStreak(times: number[], now = new Date()) {
  let weeks = 0;
  while (countBetween(times, dayStart(7 * weeks + 6, now), dayStart(7 * weeks - 1, now))) weeks++;
  return weeks;
}

export const bestWeek = (times: number[]) =>
  Math.max(0, ...times.map((t) => {
    const first = new Date(t);
    return countBetween(times, dayStart(0, first), dayStart(-7, first));
  }));
