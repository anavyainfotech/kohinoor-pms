const hotelTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true,
});

export function formatStayDateTime(date: string, time: string | null | undefined,
  recordedAt: string | Date | null | undefined, dateFormat: Intl.DateTimeFormat) {
  const day = dateFormat.format(new Date(date));
  if (time) return `${day}, ${formatStayTime(time)}`;
  if (recordedAt) return `${day}, ${hotelTime.format(new Date(recordedAt)).toUpperCase()} IST`;
  return day;
}

function formatStayTime(time: string) {
  const [hour, minute] = time.split(":");
  const hours = Number(hour);
  return `${hours % 12 || 12}:${minute} ${hours < 12 ? "AM" : "PM"} IST`;
}
