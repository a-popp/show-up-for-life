'use client';

import { useEffect, useRef } from 'react';

export function FormMessage({
  error,
  success,
}: {
  error?: string | null;
  success?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ((error || success) && ref.current) {
      ref.current.focus();
    }
  }, [error, success]);

  if (!error && !success) {
    return null;
  }

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={error ? 'alert' : 'status'}
      className={`rounded-md border p-4 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        error
          ? 'border-error-ink/30 bg-error-bg text-error-ink'
          : 'border-success-ink/30 bg-success-bg text-success-ink'
      }`}
    >
      {error ?? success}
    </div>
  );
}
