import { useEffect } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useMe, useRegister } from '@/api/queries';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { AuthShell, safeNext } from './AuthShell';

const schema = z.object({
  firstName: z.string().trim().min(1, 'Enter your first name.').max(80),
  lastName: z.string().trim().min(1, 'Enter your last name.').max(80),
  email: z.email('Enter a valid email address.'),
  phone: z.string().trim().max(32).regex(/^[+0-9 ()-]*$/, 'Use digits, spaces and + ( ) - only.').optional(),
  password: z
    .string()
    .min(8, 'Use at least 8 characters.')
    .regex(/[A-Za-z]/, 'Include at least one letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
});
type Values = z.infer<typeof schema>;

export default function Register() {
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const me = useMe();
  const register = useRegister();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { firstName: '', lastName: '', email: '', phone: '', password: '' } });

  // Surface server-side field errors (e.g. email already registered) next to the field.
  useEffect(() => {
    const err = register.error;
    if (err instanceof ApiError) for (const [k, m] of Object.entries(err.fields)) form.setError(k as keyof Values, { message: m });
  }, [register.error, form]);

  if (me.data) return <Navigate to={safeNext(sp.get('next'), '/dashboard')} replace />;

  const onSubmit = form.handleSubmit((v) =>
    register.mutate(
      { ...v, phone: v.phone || undefined },
      {
        onSuccess: ({ user }) => {
          toast.success(`Welcome to SmartPark, ${user.firstName}.`);
          navigate(safeNext(sp.get('next'), '/dashboard'), { replace: true });
        },
      },
    ),
  );
  const e = form.formState.errors;
  const serverErr = register.error instanceof ApiError && !Object.keys(register.error.fields).length ? register.error.message : null;

  return (
    <AuthShell
      title="Create your account"
      description="It takes less than a minute. You’ll add your vehicle when you book."
      footer={
        <>
          Already have an account?{' '}
          <Link to={`/login${sp.get('next') ? `?next=${encodeURIComponent(sp.get('next')!)}` : ''}`} className="font-medium text-brand-deep hover:text-brand-hover">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError>{serverErr}</FormError>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="First name" error={e.firstName?.message}>
            <Input autoComplete="given-name" {...form.register('firstName')} />
          </Field>
          <Field label="Last name" error={e.lastName?.message}>
            <Input autoComplete="family-name" {...form.register('lastName')} />
          </Field>
        </div>
        <Field label="Email" error={e.email?.message}>
          <Input type="email" autoComplete="email" placeholder="you@example.com" {...form.register('email')} />
        </Field>
        <Field label="Mobile number" optional error={e.phone?.message} hint="Used only if a gate attendant needs to reach you.">
          <Input type="tel" autoComplete="tel" placeholder="+880 1XXX XXXXXX" {...form.register('phone')} />
        </Field>
        <Field label="Password" error={e.password?.message} hint="At least 8 characters, including a letter and a number.">
          <Input type="password" autoComplete="new-password" {...form.register('password')} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={register.isPending}>
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}
