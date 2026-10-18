import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useState } from 'react';
import { useLogin, useMe } from '@/api/queries';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { homeFor } from '@/layouts/guards';
import { AuthShell, safeNext } from './AuthShell';

const schema = z.object({
  email: z.email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});
type Values = z.infer<typeof schema>;

export default function Login() {
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const me = useMe();
  const login = useLogin();
  const [show, setShow] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  if (me.data) return <Navigate to={safeNext(sp.get('next'), homeFor(me.data.role))} replace />;

  const onSubmit = form.handleSubmit((v) =>
    login.mutate(v, {
      onSuccess: ({ user }) => {
        toast.success(`Welcome back, ${user.firstName}.`);
        navigate(safeNext(sp.get('next'), homeFor(user.role)), { replace: true });
      },
    }),
  );
  const err = login.error instanceof ApiError ? login.error : null;

  return (
    <AuthShell
      title="Sign in to SmartPark"
      description="Manage your bookings, tickets and vehicles."
      footer={
        <>
          New to SmartPark?{' '}
          <Link to={`/register${sp.get('next') ? `?next=${encodeURIComponent(sp.get('next')!)}` : ''}`} className="font-medium text-brand-deep hover:text-brand-hover">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError>{err && err.code !== 'VALIDATION_ERROR' ? err.message : null}</FormError>
        <Field label="Email" error={form.formState.errors.email?.message ?? err?.fields.email}>
          <Input type="email" autoComplete="email" leading={<Mail />} placeholder="you@example.com" {...form.register('email')} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          <Input
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            leading={<Lock />}
            {...form.register('password')}
            trailing={
              <button type="button" onClick={() => setShow((s) => !s)} className="rounded-md p-1.5 text-ink-3 hover:bg-subtle hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            }
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={login.isPending}>
          Sign in
        </Button>
      </form>
    </AuthShell>
  );
}
