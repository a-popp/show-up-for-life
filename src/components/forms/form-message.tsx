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
      className={`rounded-md border p-4 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
        error
          ? 'border-red-300 bg-red-50 text-red-900'
          : 'border-green-300 bg-green-50 text-green-900'
      }`}
    >
      {error ?? success}
    </div>
  );
}
