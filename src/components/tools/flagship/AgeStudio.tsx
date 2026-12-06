"use client";

import { useEffect, useMemo, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { CopyButton, FxPrivacyNote, FxStat, fmt } from "./fx";

const DAY = 86_400_000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Parse "YYYY-MM-DD" as a local calendar date (avoids UTC off-by-one). */
function parseDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function toInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const daysInMonth = (year: number, monthIndex: number) => new Date(year, monthIndex + 1, 0).getDate();

/** Whole calendar days between two local dates, immune to DST shifts. */
function dayDiff(from: Date, to: Date): number {
  return Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / DAY);
}

function exactAge(birth: Date, asOf: Date) {
  let years = asOf.getFullYear() - birth.getFullYear();
  let months = asOf.getMonth() - birth.getMonth();
  let days = asOf.getDate() - birth.getDate();
  if (days < 0) {
    months -= 1;
    const prevMonth = asOf.getMonth() === 0 ? 11 : asOf.getMonth() - 1;
    const prevYear = asOf.getMonth() === 0 ? asOf.getFullYear() - 1 : asOf.getFullYear();
    days += daysInMonth(prevYear, prevMonth);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

/** Birthday in a given year; Feb 29 birthdays fall on Feb 28 in common years. */
function birthdayIn(birth: Date, year: number): Date {
  const month = birth.getMonth();
  const day = Math.min(birth.getDate(), daysInMonth(year, month));
  return new Date(year, month, day);
}

function nextBirthday(birth: Date, asOf: Date): Date {
  const thisYear = birthdayIn(birth, asOf.getFullYear());
  return dayDiff(asOf, thisYear) >= 0 ? thisYear : birthdayIn(birth, asOf.getFullYear() + 1);
}

const ZODIAC: Array<[string, string, number, number]> = [
  ["Capricorn", "♑", 1, 19],
  ["Aquarius", "♒", 2, 18],
  ["Pisces", "♓", 3, 20],
  ["Aries", "♈", 4, 19],
  ["Taurus", "♉", 5, 20],
  ["Gemini", "♊", 6, 20],
  ["Cancer", "♋", 7, 22],
  ["Leo", "♌", 8, 22],
  ["Virgo", "♍", 9, 22],
  ["Libra", "♎", 10, 22],
  ["Scorpio", "♏", 11, 21],
  ["Sagittarius", "♐", 12, 21],
  ["Capricorn", "♑", 12, 31],
];

function zodiac(date: Date) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const entry = ZODIAC.find(([, , m, d]) => month < m || (month === m && day <= d)) ?? ZODIAC[0];
  return { name: entry[0], symbol: entry[1] };
}

/** Pew Research generational cut-offs by birth year. */
function generation(year: number): string | null {
  if (year >= 2013) return "Generation Alpha";
  if (year >= 1997) return "Generation Z";
  if (year >= 1981) return "Millennial";
  if (year >= 1965) return "Generation X";
  if (year >= 1946) return "Baby Boomer";
  if (year >= 1928) return "Silent Generation";
  return null;
}

const longDate = new Intl.DateTimeFormat("en-US", { weekday: "short", year: "numeric", month: "long", day: "numeric" });
const plainDate = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric" });

export function AgeStudio() {
  const [birthValue, setBirthValue] = useState("1995-06-15");
  const [asOfValue, setAsOfValue] = useState("");
  const [today, setToday] = useState<Date | null>(null);

  // Resolve "today" on the client only, so server and client HTML match.
  useEffect(() => {
    const now = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client-only initialisation
    setToday(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
    setAsOfValue((current) => current || toInputValue(now));
  }, []);

  const data = useMemo(() => {
    const birth = parseDate(birthValue);
    const asOf = parseDate(asOfValue) ?? today;
    if (!birth || !asOf) return null;
    const totalDays = dayDiff(birth, asOf);
    if (totalDays < 0) return { error: "Birth date is after the “as of” date." } as const;
    const age = exactAge(birth, asOf);
    const next = nextBirthday(birth, asOf);
    const daysToNext = dayDiff(asOf, next);
    const totalMonths = age.years * 12 + age.months;
    const lastBirthday = birthdayIn(birth, next.getFullYear() - 1);
    const yearProgress = daysToNext === 0 ? 100 : (dayDiff(lastBirthday, asOf) / Math.max(1, dayDiff(lastBirthday, next))) * 100;

    const milestones = [
      { label: "10,000 days old", date: new Date(birth.getTime() + 10_000 * DAY) },
      { label: "20,000 days old", date: new Date(birth.getTime() + 20_000 * DAY) },
      { label: "1 billion seconds old", date: new Date(birth.getTime() + 1e9 * 1000) },
      { label: "2 billion seconds old", date: new Date(birth.getTime() + 2e9 * 1000) },
      { label: "1,000 weeks old", date: new Date(birth.getTime() + 1000 * 7 * DAY) },
      { label: "2,000 weeks old", date: new Date(birth.getTime() + 2000 * 7 * DAY) },
      { label: "3,000 weeks old", date: new Date(birth.getTime() + 3000 * 7 * DAY) },
      { label: "500 months old", date: new Date(birth.getFullYear(), birth.getMonth() + 500, birth.getDate()) },
    ]
      .map((item) => ({ ...item, inDays: dayDiff(asOf, item.date) }))
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    return {
      error: null,
      age,
      totalDays,
      totalMonths,
      next,
      daysToNext,
      turning: next.getFullYear() - birth.getFullYear(),
      yearProgress,
      bornOn: WEEKDAYS[birth.getDay()],
      nextOn: WEEKDAYS[next.getDay()],
      zodiac: zodiac(birth),
      generation: generation(birth.getFullYear()),
      leapBirthday: birth.getMonth() === 1 && birth.getDate() === 29,
      milestones,
    } as const;
  }, [birthValue, asOfValue, today]);

  const ageText = data && !data.error ? `${data.age.years} years, ${data.age.months} months and ${data.age.days} days` : "";

  return (
    <section className="tool-surface fx-studio" aria-label="Age calculator">
      <div className="fx-date-row">
        <label className="fx-field">
          <span>Date of birth</span>
          <input
            type="date"
            className="fx-date"
            value={birthValue}
            max={asOfValue || undefined}
            onChange={(event) => {
              setBirthValue(event.target.value);
              trackEvent("age_studio_use");
            }}
          />
        </label>
        <label className="fx-field">
          <span>Age on (defaults to today)</span>
          <input type="date" className="fx-date" value={asOfValue} onChange={(event) => setAsOfValue(event.target.value)} />
        </label>
      </div>

      {!data ? (
        <p className="fx-hint">Choose a date of birth to begin.</p>
      ) : data.error ? (
        <p className="error-text">{data.error}</p>
      ) : (
        <>
          <div className="fx-age-hero" aria-live="polite">
            <div className="fx-age-units">
              <div>
                <strong>{data.age.years}</strong>
                <span>years</span>
              </div>
              <div>
                <strong>{data.age.months}</strong>
                <span>months</span>
              </div>
              <div>
                <strong>{data.age.days}</strong>
                <span>days</span>
              </div>
            </div>
            <p className="fx-sentence">
              You are <strong>{ageText}</strong> old. You were born on a <strong>{data.bornOn}</strong>.
            </p>
            <CopyButton text={`I am ${ageText} old.`} label="Copy age" />
          </div>

          <div className="fx-birthday">
            <div>
              <span className="fx-result-label">{data.daysToNext === 0 ? "Today!" : "Next birthday"}</span>
              <strong className="fx-birthday-count">
                {data.daysToNext === 0 ? "🎉 Happy birthday!" : `${fmt(data.daysToNext)} ${data.daysToNext === 1 ? "day" : "days"}`}
              </strong>
              <span className="fx-hint">
                {data.daysToNext === 0 ? `You turn ${data.turning} today.` : `You turn ${data.turning} on ${data.nextOn}, ${plainDate.format(data.next)}.`}
                {data.leapBirthday ? " (Leap-day birthday: celebrated on Feb 28 in common years.)" : ""}
              </span>
            </div>
            <div className="fx-progress" role="img" aria-label={`${fmt(data.yearProgress, true)}% of the way to your next birthday`}>
              <span style={{ width: `${Math.min(100, data.yearProgress)}%` }} />
            </div>
          </div>

          <div className="fx-stats">
            <FxStat label="Total months" value={fmt(data.totalMonths)} />
            <FxStat label="Total weeks" value={fmt(Math.floor(data.totalDays / 7))} hint={`+ ${data.totalDays % 7} days`} />
            <FxStat label="Total days" value={fmt(data.totalDays)} accent />
            <FxStat label="Total hours" value={fmt(data.totalDays * 24)} hint="Approximate, from midnight" />
            <FxStat label="Star sign" value={`${data.zodiac.symbol} ${data.zodiac.name}`} />
            {data.generation ? <FxStat label="Generation" value={data.generation} hint="Pew Research birth-year ranges" /> : null}
          </div>

          <div className="fx-panel">
            <h3>Your life milestones</h3>
            <ul className="fx-milestones">
              {data.milestones.map((item) => (
                <li key={item.label} className={item.inDays < 0 ? "is-past" : item.inDays <= 365 ? "is-soon" : undefined}>
                  <strong>{item.label}</strong>
                  <span>{longDate.format(item.date)}</span>
                  <em>
                    {item.inDays === 0
                      ? "Today!"
                      : item.inDays < 0
                        ? `${fmt(-item.inDays)} days ago`
                        : `in ${fmt(item.inDays)} days`}
                  </em>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      <FxPrivacyNote>Your birth date stays in your browser. Nothing is sent or stored.</FxPrivacyNote>
    </section>
  );
}
