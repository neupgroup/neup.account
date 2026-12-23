'use client';

import { useEffect, useState, useTransition } from 'react';
import { useSearchParams } from 'next/navigation';
import { FlowLink } from '@/components/flow-link';
import { useToast } from '@neup/core/hooks/useToast';
import { Button } from '@neup/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { Input } from '@neup/components/ui/input';
import { Label } from '@neup/components/ui/label';
import { getPasswordResetTokenStatus, resetPasswordWithToken } from '@/services/auth/password-reset';

// Render the reset form and submit a new password against its one-time link.
export default function ResetPasswordPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [complete, setComplete] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [tokenStatus, setTokenStatus] = useState<'checking' | 'valid' | 'expired' | 'invalid'>('checking');
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  useEffect(() => {
    let isCurrent = true;
    if (!token) {
      setTokenStatus('invalid');
      return;
    }
    getPasswordResetTokenStatus(token).then((status) => {
      if (isCurrent) setTokenStatus(status);
    }).catch(() => {
      if (isCurrent) setTokenStatus('invalid');
    });
    return () => { isCurrent = false; };
  }, [token]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get('password') ?? '');
    const confirmation = String(formData.get('confirmation') ?? '');
    if (password !== confirmation) {
      toast({ variant: 'destructive', title: 'Passwords do not match', description: 'Enter the same password in both fields.' });
      return;
    }

    startTransition(async () => {
      const result = await resetPasswordWithToken({ token, password });
      if (!result.success) {
        if (result.errorCode === 'expired') {
          setTokenStatus('expired');
          return;
        }
        setTokenStatus('invalid');
        toast({ variant: 'destructive', title: 'Could not reset password', description: result.error });
        return;
      }
      setSignedIn(result.signedIn);
      setComplete(true);
    });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>{complete ? 'Password updated' : tokenStatus === 'expired' ? 'Reset link expired' : tokenStatus === 'invalid' ? 'Invalid reset link' : 'Reset your password'}</CardTitle>
          <CardDescription>{complete ? signedIn ? 'Your password has been changed and you are signed in.' : 'Your password has been changed. Sign in with your new password to continue.' : tokenStatus === 'expired' ? 'This password reset link has expired.' : tokenStatus === 'invalid' ? 'This password reset link is invalid.' : 'Choose a new password with at least 8 characters.'}</CardDescription>
        </CardHeader>
        <CardContent>
          {complete ? (
            <FlowLink className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" href={signedIn ? '/' : '/auth/signin'}>{signedIn ? 'Continue' : 'Sign in'}</FlowLink>
          ) : tokenStatus === 'checking' ? (
            <p className="text-sm text-muted-foreground">Checking reset link…</p>
          ) : tokenStatus === 'valid' ? (
            <form onSubmit={handleSubmit} className="grid gap-4">
              <div className="grid gap-2"><Label htmlFor="password">New password</Label><Input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required /></div>
              <div className="grid gap-2"><Label htmlFor="confirmation">Confirm new password</Label><Input id="confirmation" name="confirmation" type="password" minLength={8} autoComplete="new-password" required /></div>
              <Button variant="primary" type="solid" htmlType="submit" disabled={isPending}>{isPending ? 'Updating…' : 'Update password'}</Button>
            </form>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
