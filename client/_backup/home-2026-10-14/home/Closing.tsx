import { Link } from 'react-router';
import { Accordion } from 'radix-ui';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sedan } from '@/illustrations/Vehicles';
import { EASE_OUT_EXPO, Reveal, SplitReveal, Stagger, StaggerItem } from '@/motion/reveal';

/** These figures are the booking service's actual rules (see docs/DATABASE.md). */
export const RULES = [
  { value: '10', unit: 'min', label: 'Checkout hold', body: 'Your chosen space is reserved while you complete checkout.' },
  { value: '15', unit: 'min', label: 'Payment window', body: 'Unpaid bookings release the space automatically afterwards.' },
  { value: '30', unit: 'min', label: 'Early entry', body: 'Your ticket opens the barrier this long before arrival.' },
  { value: '2', unit: 'h', label: 'Free cancellation', body: 'Full refund up to two hours before arrival; 50% after that.' },
  { value: '15', unit: 'min', label: 'Grace on exit', body: 'Leave a little late without any overstay charge.' },
  { value: '0', unit: 'BDT', label: 'Real money charged', body: 'This is a university project — payments are simulated.' },
];

export const FAQ = [
  { q: 'Is my space really guaranteed?', a: 'Yes. When you select a space it is held for 10 minutes and availability is checked again on the server the moment you confirm. Two drivers can never be given the same space for overlapping times.' },
  { q: 'What happens if I arrive early or leave late?', a: 'Your ticket opens the entry barrier from 30 minutes before your booked arrival. If you leave more than 15 minutes after your booked departure, extra time is charged per started hour at 1.5× the space’s hourly rate.' },
  { q: 'Can I cancel?', a: 'Cancel for free up to 2 hours before arrival for a full refund. Within 2 hours of arrival, 50% is refunded. Bookings can’t be cancelled online once they have started.' },
  { q: 'Are payments real?', a: 'No. The payment step is a clearly labelled simulator — no card details are collected and no money is charged.' },
  { q: 'Is the map accurate?', a: 'Pins are placed from each location’s coordinates, but the map artwork is schematic and not to scale. Use the directions link on a location page for navigation.' },
];

export function Trust() {
  return (
    <section id="faq" className="scroll-mt-20 py-24 sm:py-32" aria-labelledby="trust-title">
      <div className="container-app">
        <div className="grid gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <Reveal>
              <p className="text-meta font-semibold uppercase tracking-[0.12em] text-brand-deep">What to expect</p>
            </Reveal>
            <SplitReveal as="h2" text="Clear rules. No surprises." className="mt-4 text-[2rem] font-semibold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[2.75rem]" />
            <Reveal delay={0.08}>
              <p className="mt-5 max-w-md text-body text-ink-2">Every booking follows the same server-enforced rules — here they are in full.</p>
            </Reveal>
            <Accordion.Root type="single" collapsible className="mt-10 divide-y divide-line border-y border-line">
              {FAQ.map((f, i) => (
                <Accordion.Item key={f.q} value={`q${i}`}>
                  <Accordion.Header>
                    <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 py-5 text-left text-card font-medium text-ink transition-colors hover:text-brand-deep">
                      {f.q}
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line transition-[transform,background-color] duration-[var(--dur-base)] group-hover:bg-subtle group-data-[state=open]:rotate-180">
                        <ChevronDown className="size-4 text-ink-2" aria-hidden />
                      </span>
                    </Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="overflow-hidden pb-5 pr-10 text-sm leading-relaxed text-ink-2">{f.a}</Accordion.Content>
                </Accordion.Item>
              ))}
            </Accordion.Root>
          </div>

          <Stagger as="ul" className="grid gap-px self-start overflow-hidden rounded-[var(--radius-2xl)] border border-line bg-line sm:grid-cols-2">
            {RULES.map((r) => (
              <StaggerItem key={r.label} as="li" className="bg-surface p-7">
                <p className="flex items-baseline gap-1 tracking-tight text-ink">
                  <span className="text-[3rem] font-semibold leading-none tabular">{r.value}</span>
                  <span className="text-[1.25rem] font-semibold text-ink-3">{r.unit}</span>
                </p>
                <p className="mt-4 font-semibold text-ink">{r.label}</p>
                <p className="mt-1 text-sm text-ink-2">{r.body}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  const reduce = useReducedMotion();
  return (
    <section className="container-app pb-24 sm:pb-32" aria-labelledby="cta-title">
      <div className="relative overflow-hidden rounded-[var(--radius-3xl)] bg-navy px-6 pb-0 pt-14 sm:px-14 sm:pt-20">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(159_176_200/0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgb(159_176_200/0.06)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_70%_80%_at_50%_0%,#000,transparent)]" />
          <div className="absolute -top-32 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgb(7_155_142/0.3),transparent_62%)]" />
        </div>
        <div className="relative mx-auto max-w-2xl text-center">
          <SplitReveal as="h2" text="Make your next arrival effortless." className="text-[2.25rem] font-semibold leading-[1.05] tracking-[-0.04em] text-white sm:text-[3.25rem]" />
          <Reveal delay={0.1}>
            <p className="mx-auto mt-5 max-w-md text-body text-navy-ink">Reserve an exact space in under a minute and drive straight in.</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Button asChild size="xl" variant="accent">
                <Link to="/parking">
                  Find Your Parking Space <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="xl" variant="inverse">
                <Link to="/register">Create an account</Link>
              </Button>
            </div>
          </Reveal>
        </div>
        {/* The car pulls into frame along a glowing lane as the panel enters view */}
        <div className="relative mx-auto mt-10 max-w-3xl" aria-hidden>
          <div className="absolute inset-x-0 bottom-[9%] h-px bg-gradient-to-r from-transparent via-lime/60 to-transparent" />
          <motion.div
            className="vehicle-stage relative mx-auto w-[78%]"
            initial={reduce ? false : { x: '-55%', opacity: 0 }}
            whileInView={{ x: '0%', opacity: 1 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 1.4, ease: EASE_OUT_EXPO }}
          >
            <Sedan body="#F4F7FB" electric title="" className="h-auto w-full translate-y-[6%]" />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
