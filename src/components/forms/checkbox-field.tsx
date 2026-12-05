'use client';

import { useId, type ReactNode } from 'react';

export function CheckboxField({
  name,
  children,
  required = false,
}: {
  name: string;
  children: ReactNode;
  required?: boolean;
}) {
  const id = useId();

  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        name={name}
        type="checkbox"
        required={required}
        value="true"
        className="mt-1 h-5 w-5 rounded border-line accent-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />
      <label htmlFor={id} className="text-sm text-ink">
        {children}
      </label>
    </div>
  );
}
