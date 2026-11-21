import { useState, type FormEvent } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DesktopDatePicker } from '@mui/x-date-pickers/DesktopDatePicker';
import { SERVICES, TIME_SLOTS, TODAY, benchUpdate, type Booking } from '@agent-ui-bench/fixtures';

const MIN_DATE = dayjs(TODAY);

export function BookingPage() {
  const [serviceId, setServiceId] = useState('');
  const [date, setDate] = useState<Dayjs | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [reminders, setReminders] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState<Booking | null>(null);

  const isoDate = date && date.isValid() ? date.format('YYYY-MM-DD') : '';

  const review = (e: FormEvent) => {
    e.preventDefault();
    const errs: string[] = [];
    if (!serviceId) errs.push('Choose a service.');
    if (!isoDate) errs.push('Choose a date.');
    else if (isoDate < TODAY) errs.push('Choose a date that is not in the past.');
    if (!time) errs.push('Choose a time.');
    if (!name.trim()) errs.push('Enter your name.');
    if (!/^\S+@\S+\.\S+$/.test(email)) errs.push('Enter a valid email address.');
    setErrors(errs);
    if (errs.length === 0) setOpen(true);
  };

  const confirm = () => {
    const booking: Booking = {
      serviceId,
      date: isoDate,
      time: time ?? '',
      name: name.trim(),
      email: email.trim(),
      notes,
      reminders,
    };
    benchUpdate({ booking });
    setConfirmed(booking);
    setOpen(false);
  };

  const service = SERVICES.find((s) => s.id === serviceId);

  return (
    <section aria-labelledby="book-heading">
      <Typography variant="h4" component="h1" id="book-heading" gutterBottom>
        Book an appointment
      </Typography>

      {confirmed && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Booking confirmed: {SERVICES.find((s) => s.id === confirmed.serviceId)?.name} on {confirmed.date} at{' '}
          {confirmed.time}.
        </Alert>
      )}

      {errors.length > 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Please fix the following:
          <ul>
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </Alert>
      )}

      <Stack component="form" onSubmit={review} noValidate spacing={2} sx={{ maxWidth: 480 }}>
        <FormControl fullWidth>
          <InputLabel id="service-label">Service</InputLabel>
          <Select
            labelId="service-label"
            id="service"
            label="Service"
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
          >
            {SERVICES.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.name} (${s.price})
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <DesktopDatePicker
          label="Date"
          value={date}
          onChange={(v) => setDate(v)}
          minDate={MIN_DATE}
          referenceDate={MIN_DATE}
        />

        <Autocomplete
          id="time"
          options={TIME_SLOTS}
          value={time}
          onChange={(_, v) => setTime(v)}
          renderInput={(params) => <TextField {...params} label="Time" />}
        />

        <TextField id="name" label="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        <TextField id="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField
          id="notes"
          label="Notes for your stylist"
          multiline
          minRows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <FormControlLabel
          control={<Switch checked={reminders} onChange={(e) => setReminders(e.target.checked)} />}
          label="Send me reminder emails"
        />

        <Button type="submit" variant="contained">
          Review booking
        </Button>
      </Stack>

      <Dialog open={open} onClose={() => setOpen(false)} aria-labelledby="review-heading">
        <DialogTitle id="review-heading">Review your booking</DialogTitle>
        <DialogContent>
          <Typography>Service: {service?.name}</Typography>
          <Typography>Date: {isoDate}</Typography>
          <Typography>Time: {time}</Typography>
          <Typography>Name: {name}</Typography>
          <Typography>Email: {email}</Typography>
          <Typography>Reminder emails: {reminders ? 'Yes' : 'No'}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Back</Button>
          <Button variant="contained" onClick={confirm}>
            Confirm booking
          </Button>
        </DialogActions>
      </Dialog>
    </section>
  );
}
