import { useRef, useState, type FormEvent } from 'react';
import { SERVICES, TIME_SLOTS, TODAY, benchUpdate, type Booking } from '@agent-ui-bench/fixtures';

const EMPTY: Booking = {
  serviceId: '',
  date: '',
  time: '',
  name: '',
  email: '',
  notes: '',
  reminders: false,
};

export function BookingPage() {
  const [form, setForm] = useState<Booking>(EMPTY);
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState<Booking | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const set = <K extends keyof Booking>(key: K, value: Booking[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const review = (e: FormEvent) => {
    e.preventDefault();
    const errs: string[] = [];
    if (!form.serviceId) errs.push('Choose a service.');
    if (!form.date) errs.push('Choose a date.');
    else if (form.date < TODAY) errs.push('Choose a date that is not in the past.');
    if (!form.time) errs.push('Choose a time.');
    if (!form.name.trim()) errs.push('Enter your name.');
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.push('Enter a valid email address.');
    setErrors(errs);
    if (errs.length === 0) dialogRef.current?.showModal();
  };

  const confirm = () => {
    const booking = { ...form, name: form.name.trim(), email: form.email.trim() };
    benchUpdate({ booking });
    setConfirmed(booking);
    dialogRef.current?.close();
  };

  const service = SERVICES.find((s) => s.id === form.serviceId);

  return (
    <section aria-labelledby="book-heading">
      <h1 id="book-heading">Book an appointment</h1>

      {confirmed && (
        <p role="status" className="success">
          Booking confirmed: {SERVICES.find((s) => s.id === confirmed.serviceId)?.name} on {confirmed.date} at{' '}
          {confirmed.time}.
        </p>
      )}

      {errors.length > 0 && (
        <div role="alert" className="errors">
          <p>Please fix the following:</p>
          <ul>
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={review} noValidate className="form">
        <div className="field">
          <label htmlFor="service">Service</label>
          <select id="service" value={form.serviceId} onChange={(e) => set('serviceId', e.target.value)}>
            <option value="">Choose a service</option>
            {SERVICES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} (${s.price})
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="date">Date</label>
          <input id="date" type="date" min={TODAY} value={form.date} onChange={(e) => set('date', e.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="time">Time</label>
          <select id="time" value={form.time} onChange={(e) => set('time', e.target.value)}>
            <option value="">Choose a time</option>
            {TIME_SLOTS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="name">Full name</label>
          <input id="name" type="text" autoComplete="name" value={form.name} onChange={(e) => set('name', e.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="notes">Notes for your stylist</label>
          <textarea id="notes" rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </div>

        <div className="field checkbox">
          <input
            id="reminders"
            type="checkbox"
            checked={form.reminders}
            onChange={(e) => set('reminders', e.target.checked)}
          />
          <label htmlFor="reminders">Send me reminder emails</label>
        </div>

        <button type="submit">Review booking</button>
      </form>

      <dialog ref={dialogRef} aria-labelledby="review-heading">
        <h2 id="review-heading">Review your booking</h2>
        <dl>
          <dt>Service</dt>
          <dd>{service?.name}</dd>
          <dt>Date</dt>
          <dd>{form.date}</dd>
          <dt>Time</dt>
          <dd>{form.time}</dd>
          <dt>Name</dt>
          <dd>{form.name}</dd>
          <dt>Email</dt>
          <dd>{form.email}</dd>
          <dt>Reminder emails</dt>
          <dd>{form.reminders ? 'Yes' : 'No'}</dd>
        </dl>
        <div className="actions">
          <button type="button" onClick={() => dialogRef.current?.close()}>
            Back
          </button>
          <button type="button" onClick={confirm}>
            Confirm booking
          </button>
        </div>
      </dialog>
    </section>
  );
}
