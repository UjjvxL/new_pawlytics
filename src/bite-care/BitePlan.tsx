import { useState } from "react";
import { CalendarPlus, MapPin, Syringe } from "lucide-react";
import { DEMO_CARE_NETWORK } from "../demoAuthorityData";
import { DOSE_SCHEDULES, buildDoseCalendar, doseDates, findSchedule, parseDateInput, toDateInputValue } from "./schedule";

/** Sample bite-care centres from the demo network: open ones first, then nearest. */
const SAMPLE_VACCINE_CENTRES = DEMO_CARE_NETWORK.filter((place) => place.type === "Human bite care")
  .map((place) => ({
    ...place,
    doses: Number(/\d+/.exec(place.capacity)?.[0] ?? 0),
    km: Number.parseFloat(place.distance),
  }))
  .sort((a, b) => Number(b.status === "Open") - Number(a.status === "Open") || a.km - b.km);

/** A plain Google Maps link: no API key, no billing. */
const directionsUrl = (name: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${name}, Greater Noida`)}`;

const DOSE_DATE = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });

/** After a bite: where to get the vaccine, and calendar reminders for every dose. */
export default function BitePlan({ demo }: { demo: boolean }) {
  const [firstDose, setFirstDose] = useState(() => toDateInputValue(new Date()));
  const [scheduleId, setScheduleId] = useState<string>(DOSE_SCHEDULES[0].id);
  const [downloaded, setDownloaded] = useState(false);
  const schedule = findSchedule(scheduleId);
  const start = parseDateInput(firstDose);
  const dates = start ? doseDates(start, schedule.days) : [];

  function addToCalendar() {
    const url = URL.createObjectURL(new Blob([buildDoseCalendar(dates)], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "rabies-vaccine-reminders.ics";
    document.body.append(link); // Firefox only follows links that are in the page.
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setDownloaded(true);
  }

  return (
    <section className="bite-plan" aria-labelledby="bite-plan-centres">
      <h3 id="bite-plan-centres">
        <Syringe aria-hidden="true" /> Get the rabies vaccine
      </h3>
      {demo ? (
        <>
          <p className="bite-plan-note">Sample centres and vaccine stock for the demo.</p>
          <ul className="vaccine-centres">
            {SAMPLE_VACCINE_CENTRES.map((centre, index) => (
              <li key={centre.name} className={index === 0 ? "nearest" : undefined}>
                <div>
                  {index === 0 && <small>Nearest open centre with vaccine</small>}
                  <strong>{centre.name}</strong>
                  <span>
                    {centre.distance} · {centre.eta} · {centre.status} · {centre.doses} doses in stock
                  </span>
                </div>
                <a href={directionsUrl(centre.name)} target="_blank" rel="noreferrer" aria-label={`Directions to ${centre.name} in Google Maps`}>
                  <MapPin aria-hidden="true" /> Directions
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="bite-plan-note">
          Vaccine stock changes daily. Call the centre before you go, or go to the nearest government hospital.
        </p>
      )}

      <h3 id="bite-plan-doses">
        <CalendarPlus aria-hidden="true" /> Don't miss a dose
      </h3>
      <p className="bite-plan-note">Day 0 is your first dose. Choose the schedule on your vaccination card.</p>
      <label className="bite-plan-date">
        First dose
        <input
          type="date"
          value={firstDose}
          onChange={(event) => {
            setFirstDose(event.target.value);
            setDownloaded(false);
          }}
        />
      </label>
      <fieldset className="dose-schedules">
        <legend>Schedule</legend>
        {DOSE_SCHEDULES.map((option) => (
          <label key={option.id}>
            <input
              type="radio"
              name="dose-schedule"
              value={option.id}
              checked={schedule.id === option.id}
              onChange={() => {
                setScheduleId(option.id);
                setDownloaded(false);
              }}
            />
            <span>
              <strong>{option.label}</strong>
              <small>{option.detail}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {dates.length > 0 && (
        <ol className="dose-dates" aria-labelledby="bite-plan-doses">
          {dates.map((date, index) => (
            <li key={date.getTime()}>
              <b>Dose {index + 1}</b>
              {DOSE_DATE.format(date)}
            </li>
          ))}
        </ol>
      )}
      <button type="button" className="submit-report bite-plan-calendar" onClick={addToCalendar} disabled={!dates.length}>
        <CalendarPlus aria-hidden="true" /> Add dose reminders to calendar
      </button>
      {downloaded && (
        <p className="bite-plan-note" role="status">
          Calendar file downloaded. Open it to add {dates.length} reminders at 9:00 on each dose day.
        </p>
      )}
    </section>
  );
}
