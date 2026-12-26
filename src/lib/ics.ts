import type { Boat, Customer, Status, WorkOrder } from "./types";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toICSDate(date: string, allDay = true) {
  const clean = date.slice(0, 10).replace(/-/g, "");
  if (allDay) return clean;
  const d = new Date(date);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function escapeICS(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function fold(line: string) {
  if (line.length <= 74) return line;
  const parts = [line.slice(0, 74)];
  let rest = line.slice(74);
  while (rest.length) {
    parts.push(` ${rest.slice(0, 73)}`);
    rest = rest.slice(73);
  }
  return parts.join("\r\n");
}

export type CalendarJob = WorkOrder & {
  customer_name: string;
  boat_name: string | null;
  boat_location: string | null;
  status_name: string;
};

export function workOrderEventDates(job: { scheduled_date: string | null; due_date: string | null; date_created: string }) {
  const start = (job.scheduled_date || job.due_date || job.date_created).slice(0, 10);
  const endDate = new Date(`${start}T00:00:00Z`);
  endDate.setUTCDate(endDate.getUTCDate() + 1);
  const end = endDate.toISOString().slice(0, 10);
  return { start, end };
}

export function buildICS(jobs: CalendarJob[], calendarName = "Penders Sailing Solutions") {
  const stamp = toICSDate(new Date().toISOString(), false);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Penders Sailing Solutions//Work Orders//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeICS(calendarName)}`,
    "X-WR-TIMEZONE:America/New_York",
  ];

  for (const job of jobs) {
    const { start, end } = workOrderEventDates(job);
    const location = job.location || job.boat_location || "";
    const summary = `${job.wo_number} · ${job.title}`;
    const description = [
      `Customer: ${job.customer_name}`,
      job.boat_name ? `Boat: ${job.boat_name}` : "",
      `Status: ${job.status_name}`,
      job.scope || "",
    ]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${job.wo_number}@penders-sailing-solutions`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${toICSDate(start)}`,
      `DTEND;VALUE=DATE:${toICSDate(end)}`,
      `SUMMARY:${escapeICS(summary)}`,
      `DESCRIPTION:${escapeICS(description)}`,
      location ? `LOCATION:${escapeICS(location)}` : "",
      `STATUS:${job.status_name === "Completed" || job.status_name === "Invoiced" ? "CONFIRMED" : "TENTATIVE"}`,
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return lines.filter(Boolean).map(fold).join("\r\n") + "\r\n";
}

export function googleCalendarUrl(opts: {
  title: string;
  details: string;
  location: string;
  start: string;
  end: string;
}) {
  const dates = `${opts.start.replace(/-/g, "")}/${opts.end.replace(/-/g, "")}`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: opts.title,
    dates,
    details: opts.details,
    location: opts.location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function singleWorkOrderICS(
  job: WorkOrder,
  customer: Customer,
  boat: Boat | null,
  status: Status
) {
  return buildICS([
    {
      ...job,
      customer_name: customer.name,
      boat_name: boat?.name || null,
      boat_location: boat?.location || null,
      status_name: status.name,
    },
  ]);
}
