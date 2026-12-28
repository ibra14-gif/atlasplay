// The venue keeps hours 24 and 25 on the previous operational day.
export function playDate({date, start}) {
  return new Date(Date.parse(date) + Math.floor(start / 24) * 86400000).toISOString().slice(0,10);
}

export function pastStart({date, start}, now) {
  const [y,m,d] = date.split("-").map(Number);
  return Date.UTC(y,m-1,d,start) <= Date.UTC(now.getFullYear(),now.getMonth(),now.getDate(),now.getHours());
}
