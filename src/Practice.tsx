import { Check } from "lucide-react";
import { day } from "./shared";

export function Practice({ days, today }: { days: string[]; today: string }) {
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today + "T12:00:00");
    d.setDate(d.getDate() - 6 + i);
    return {
      date: day(d),
      name: d.toLocaleDateString("en-US", { weekday: "short" }),
      num: d.getDate(),
      done: days.includes(day(d)),
    };
  });
  const count = week.filter((d) => d.done).length;
  return (
    <section className="paper practice">
      <div className="row between">
        <h2>Last 7 days</h2>
        <small>{count} of 7 completed</small>
      </div>
      <div className="week">
        {week.map((d) => (
          <div
            key={d.date}
            className={d.done ? "complete" : ""}
            aria-current={d.date === today ? "date" : undefined}
          >
            <small>{d.name}</small>
            <span aria-label={d.date + (d.done ? " completed" : " incomplete")}>
              {d.done ? <Check /> : d.num}
            </span>
          </div>
        ))}
      </div>
      <small>
        {days.length} daily {days.length === 1 ? "practice" : "practices"}{" "}
        completed overall. A new lesson arrives at midnight.
      </small>
    </section>
  );
}
