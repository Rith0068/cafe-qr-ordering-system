'use client';

import Link from 'next/link';
import { KeyRound, ShieldCheck, WifiOff } from 'lucide-react';
import { login } from '@/lib/auth';
import { useAdmin } from '@/hooks/use-admin';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ListSkeleton } from '@/components/ui/list';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * The owner's pages (app/admin/layout.tsx): children for an admin; for
 * someone signed out, `signedOut` (a <Welcome />) or a sign-in; for someone
 * signed in who is not an admin, a calm "This page is for the owner". It
 * only decides what to show: each admin API route checks with requireAdmin
 * (lib/admin.ts).
 */
export function AdminOnly({
  children,
  signedOut,
  backHref = '/',
}: {
  children: React.ReactNode;
  signedOut?: React.ReactNode;
  /** Where "Back to the site" goes. */
  backHref?: string;
}) {
  const { isAdmin, ready, user, error, retry } = useAdmin();

  if (!ready) {
    return (
      <div aria-busy className="flex flex-col gap-4">
        <Skeleton className="h-28 rounded-2xl" />
        <ListSkeleton rows={4} />
      </div>
    );
  }
  if (!user) {
    return (
      signedOut ?? (
        <EmptyState
          icon={<KeyRound />}
          title="The owner's pages"
          description="Sign in with the KOOMPI ID of the person who runs this place to manage it."
          action={<Button onClick={login}>Sign in with KOOMPI ID</Button>}
        />
      )
    );
  }
  if (error) {
    return (
      <EmptyState
        icon={<WifiOff />}
        title="Could not check your access"
        description="Check your connection, then try again."
        action={<Button variant="outline" onClick={retry}>Try again</Button>}
      />
    );
  }
  if (!isAdmin) {
    return (
      <EmptyState
        icon={<ShieldCheck />}
        title="This page is for the owner"
        description="You are signed in, but this account does not manage this place. If it should, ask the owner to add you as an admin."
        action={
          <Button variant="outline" asChild>
            <Link href={backHref}>Back to the site</Link>
          </Button>
        }
      />
    );
  }
  return <>{children}</>;
}
