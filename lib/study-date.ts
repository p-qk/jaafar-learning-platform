const baghdadDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Baghdad",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function studyDateKey(date = new Date()) {
  return baghdadDate.format(date);
}

export function studyWeekday(dateKey: string) {
  return new Date(dateKey + "T00:00:00Z").getUTCDay();
}
