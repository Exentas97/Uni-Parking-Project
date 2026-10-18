import { useLocation } from 'react-router';
import { PageHeader } from '@/components/ui/layout';

const TERMS = [
  ['Reservations', 'A reservation gives you the right to park one vehicle in the selected space for the booked period. Spaces are held for 10 minutes during checkout and confirmed only after payment succeeds.'],
  ['Arrival and departure', 'Tickets are valid from 30 minutes before the booked arrival until the booked departure, and admit one entry. Leaving more than 15 minutes late is charged per started hour at the location’s overstay rate.'],
  ['Cancellations', 'Cancel up to 2 hours before arrival for a full refund. Cancellations within 2 hours of arrival are refunded at 50%. Bookings cannot be cancelled online after they start.'],
  ['Payments', 'This is a university project. All payments are simulated: no card details are collected and no money is transferred.'],
];

const PRIVACY = [
  ['What we store', 'Your name, email address, optional mobile number, vehicle details and booking history — only what is needed to run your reservations.'],
  ['Passwords and sessions', 'Passwords are stored as Argon2 hashes and never in readable form. Sign-in uses a secure, http-only session cookie.'],
  ['Tickets', 'The QR code on your ticket holds a random token. It contains no personal details and is useless once used, expired or cancelled.'],
  ['Audit records', 'Administrative actions are recorded in an append-only log so changes to bookings and facilities can be traced.'],
];

export default function Policy() {
  const privacy = useLocation().pathname === '/privacy';
  const sections = privacy ? PRIVACY : TERMS;
  return (
    <div className="container-narrow max-w-3xl py-12 sm:py-16">
      <PageHeader title={privacy ? 'Privacy' : 'Terms of use'} description={privacy ? 'How SmartPark handles your information.' : 'The rules that apply to SmartPark reservations.'} />
      <div className="space-y-8">
        {sections.map(([h, body]) => (
          <section key={h}>
            <h2 className="text-card font-semibold text-ink">{h}</h2>
            <p className="mt-2 text-body text-ink-2">{body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
