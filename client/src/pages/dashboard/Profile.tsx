import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useChangePassword, useMe, useUpdateProfile } from '@/api/queries';
import { ApiError, errorMessage } from '@/lib/api';
import { dateNumeric } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, PageHeader } from '@/components/ui/layout';
import { PageLoader } from '@/components/ui/states';

const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'Enter your first name.').max(80),
  lastName: z.string().trim().min(1, 'Enter your last name.').max(80),
  phone: z.string().trim().max(32).regex(/^[+0-9 ()-]*$/, 'Use digits, spaces and + ( ) - only.'),
});
const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: z.string().min(8, 'Use at least 8 characters.').regex(/[A-Za-z]/, 'Include a letter.').regex(/[0-9]/, 'Include a number.'),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { message: 'Passwords don’t match.', path: ['confirm'] });

function ProfileForm() {
  const me = useMe();
  const update = useUpdateProfile();
  const form = useForm({ resolver: zodResolver(profileSchema), values: { firstName: me.data?.firstName ?? '', lastName: me.data?.lastName ?? '', phone: me.data?.phone ?? '' } });
  const e = form.formState.errors;
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => update.mutate({ ...v, phone: v.phone || null }, { onSuccess: () => toast.success('Profile updated.') }))}
      className="space-y-5 px-5 pb-6 pt-5 sm:px-6"
    >
      <FormError>{update.isError ? errorMessage(update.error) : null}</FormError>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="First name" error={e.firstName?.message}>
          <Input autoComplete="given-name" {...form.register('firstName')} />
        </Field>
        <Field label="Last name" error={e.lastName?.message}>
          <Input autoComplete="family-name" {...form.register('lastName')} />
        </Field>
      </div>
      <Field label="Email" hint="Contact support to change the email on your account.">
        <Input value={me.data?.email ?? ''} disabled readOnly />
      </Field>
      <Field label="Mobile number" optional error={e.phone?.message}>
        <Input type="tel" autoComplete="tel" {...form.register('phone')} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={update.isPending} disabled={!form.formState.isDirty}>
          Save changes
        </Button>
      </div>
    </form>
  );
}

function PasswordForm() {
  const change = useChangePassword();
  const form = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } });
  useEffect(() => {
    if (change.error instanceof ApiError) for (const [k, m] of Object.entries(change.error.fields)) form.setError(k as 'currentPassword', { message: m });
  }, [change.error, form]);
  const e = form.formState.errors;
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) =>
        change.mutate(
          { currentPassword: v.currentPassword, newPassword: v.newPassword },
          {
            onSuccess: () => {
              toast.success('Password changed. Other devices have been signed out.');
              form.reset();
            },
          },
        ),
      )}
      className="space-y-5 px-5 pb-6 pt-5 sm:px-6"
    >
      <Field label="Current password" error={e.currentPassword?.message}>
        <Input type="password" autoComplete="current-password" {...form.register('currentPassword')} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="New password" error={e.newPassword?.message} hint="8+ characters with a letter and a number.">
          <Input type="password" autoComplete="new-password" {...form.register('newPassword')} />
        </Field>
        <Field label="Confirm new password" error={e.confirm?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('confirm')} />
        </Field>
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="secondary" loading={change.isPending}>
          Update password
        </Button>
      </div>
    </form>
  );
}

export default function Profile() {
  const me = useMe();
  if (!me.data) return <PageLoader />;
  return (
    <div className="max-w-3xl">
      <PageHeader title="Profile & security" description={`Member since ${dateNumeric(me.data.createdAt)}.`} />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Personal details" description="Shown to gate staff only when they need to identify your booking." />
          <ProfileForm />
        </Card>
        <Card>
          <CardHeader title="Password" description="Changing your password signs you out on every other device." />
          <PasswordForm />
        </Card>
      </div>
    </div>
  );
}
