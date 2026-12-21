import { useEffect, useMemo, useState } from "react";
import { Check, Settings2, Target } from "lucide-react";
import { useApp } from "../../store";
import { useLocale, useT } from "../../i18n";
import {
  DAY_END_OPTIONS, calendarWeeks, dateOf, level, summarize, writingDay, type Writing,
} from "../../model/writing";
import { useGoHome } from "../../hooks/useGoHome";
import { Button, Field, IconButton, Modal, Select, TextInput } from "../../ui";

const CALENDAR_WEEKS = 26;

/** Date of the writing day; updates itself when the day changes (with the app open). */
function useToday(dayEnd: number): string {
  const [today, setToday] = useState(() => writingDay(new Date(), dayEnd));
  useEffect(() => {
    const tick = () => setToday(writingDay(new Date(), dayEnd));
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [dayEnd]);
  return today;
}

const progress = (words: number, goal: number) => (goal > 0 ? Math.min(1, words / goal) : 0);

/** Small sidebar bar: today's words against the goal (only if there is a goal). */
export function DailyGoalBar() {
  const t = useT();
  const locale = useLocale();
  const writing = useApp((s) => s.writing);
  const goHome = useGoHome();
  const today = useToday(writing.dayEnd);
  if (writing.goal <= 0) return null;
  const words = writing.days[today]?.words ?? 0;
  const met = words >= writing.goal;
  return (
    <button type="button" className={`goal-bar ${met ? "is-met" : ""}`} onClick={goHome} aria-label={t.writing.open}>
      <span className="goal-bar__text">
        {met && <Check size={12} strokeWidth={3} />}
        {t.writing.sidebar(words, writing.goal, locale)}
      </span>
      <span className="goal-bar__track"><span className="goal-bar__fill" style={{ width: `${progress(words, writing.goal) * 100}%` }} /></span>
    </button>
  );
}

/** "Tu escritura" (Your writing) box on the home: today, streak, recent days and calendar. */
export function WritingCard() {
  const t = useT();
  const locale = useLocale();
  const writing = useApp((s) => s.writing);
  const today = useToday(writing.dayEnd);
  const [editing, setEditing] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const sum = useMemo(() => summarize(writing, today), [writing, today]);
  const weeks = useMemo(() => calendarWeeks(today, CALENDAR_WEEKS), [today]);
  const { goal } = writing;
  const met = goal > 0 && sum.today >= goal;

  const hoveredWords = hovered ? writing.days[hovered]?.words ?? 0 : 0;

  return (
    <section className="writing">
      <h4 className="section-label">{t.writing.title}</h4>
      <div className="writing-card">
        <div className="writing-today">
          {goal > 0 ? (
            <>
              <div className="writing-today__count">
                <span className="writing-today__num">{sum.today.toLocaleString(locale)}</span>
                <span className="writing-today__of">{t.writing.ofGoal(goal, locale)}</span>
              </div>
              <div className={`writing-progress ${met ? "is-met" : ""}`}>
                <span style={{ width: `${progress(sum.today, goal) * 100}%` }} />
              </div>
              <div className="writing-today__note">
                {met ? <><Check size={13} strokeWidth={3} /> {t.writing.met}</> : t.writing.left(goal - sum.today, locale)}
              </div>
            </>
          ) : (
            <>
              <div className="writing-today__count">
                <span className="writing-today__num">{sum.today.toLocaleString(locale)}</span>
                <span className="writing-today__of">{t.writing.todayLabel(sum.today)}</span>
              </div>
              <Button size="sm" icon={<Target size={14} />} onClick={() => setEditing(true)}>{t.writing.setGoal}</Button>
            </>
          )}

          <dl className="writing-stats">
            <div><dt>{t.writing.streak}</dt><dd>{t.writing.days(sum.streak)}</dd></div>
            <div><dt>{t.writing.week}</dt><dd>{t.writing.words(sum.week, locale)}</dd></div>
            <div><dt>{t.writing.best}</dt><dd>{sum.best ? t.writing.words(sum.best.words, locale) : "—"}</dd></div>
          </dl>
        </div>

        <div className="writing-calendar">
          <div className="writing-calendar__head">
            <span>{t.writing.calendar}</span>
            <span className="writing-calendar__tools">
              <span className="writing-legend" aria-hidden="true">
                {t.writing.less}
                {[0, 1, 2, 3, 4].map((l) => <span key={l} className={`writing-cell l${l}`} />)}
                {t.writing.more}
              </span>
              {goal > 0 && <IconButton label={t.writing.settings} icon={<Settings2 size={14} />} onClick={() => setEditing(true)} />}
            </span>
          </div>
          <div className="writing-grid" onMouseLeave={() => setHovered(null)}>
            {weeks.map((col, c) => (
              <div key={c} className="writing-grid__col">
                {col.map((day, r) => day ? (
                  <span
                    key={r}
                    className={`writing-cell l${level(writing.days[day], goal)} ${day === today ? "is-today" : ""} ${day === hovered ? "is-hovered" : ""}`}
                    onMouseEnter={() => setHovered(day)}
                  />
                ) : <span key={r} className="writing-cell is-future" />)}
              </div>
            ))}
          </div>
          <div className="writing-calendar__info">
            {hovered ? t.writing.dayInfo(dateOf(hovered), hoveredWords, locale) : t.writing.hoverHint}
          </div>
        </div>
      </div>
      {editing && <GoalDialog writing={writing} onClose={() => setEditing(false)} />}
    </section>
  );
}

function GoalDialog({ writing, onClose }: { writing: Writing; onClose: () => void }) {
  const t = useT();
  const setWritingGoal = useApp((s) => s.setWritingGoal);
  const [goal, setGoal] = useState(writing.goal ? String(writing.goal) : "");
  const [dayEnd, setDayEnd] = useState(writing.dayEnd);
  const save = () => {
    const n = parseInt(goal.replace(/\D/g, ""), 10);
    setWritingGoal({ goal: Number.isFinite(n) ? n : 0, dayEnd });
    onClose();
  };
  return (
    <Modal
      title={t.writing.dialogTitle}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={save}>{t.writing.save}</Button>
        </>
      }
    >
      <div className="goal-form">
        <Field label={t.writing.goalLabel}>
          <TextInput
            autoFocus
            inputMode="numeric"
            value={goal}
            placeholder={t.writing.goalPlaceholder}
            onChange={(e) => setGoal(e.target.value.replace(/\D/g, "").slice(0, 6))}
            onKeyDown={(e) => { if (e.key === "Enter") save(); }}
          />
        </Field>
        <p className="goal-form__help">{t.writing.goalHelp}</p>
        <Field label={t.writing.dayEndLabel} as="div">
          <Select
            value={String(dayEnd)}
            options={DAY_END_OPTIONS.map((h) => ({ value: String(h), label: t.writing.hour(h) }))}
            onChange={(v) => setDayEnd(Number(v))}
            ariaLabel={t.writing.dayEndLabel}
          />
        </Field>
        <p className="goal-form__help">{t.writing.dayEndHelp}</p>
      </div>
    </Modal>
  );
}
