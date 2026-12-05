'use client';

import { useId } from 'react';

export function TextField({
  label,
  name,
  type = 'text',
  autoComplete,
  inputMode,
  required = false,
  min,
  max,
  minLength,
  maxLength,
  hint,
  defaultValue,
  disabled,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  inputMode?: 'numeric' | 'text' | 'email' | 'tel' | 'url' | 'decimal';
  required?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  hint?: string;
  defaultValue?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required ? (
          <span className="text-error-ink" aria-hidden="true">
            {' '}
            *
          </span>
        ) : null}
      </label>
      {hint ? (
        <p id={hintId} className="text-sm text-ink-soft">
          {hint}
        </p>
      ) : null}
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        required={required}
        min={min}
        max={max}
        minLength={minLength}
        maxLength={maxLength}
        defaultValue={defaultValue}
        disabled={disabled}
        aria-describedby={hintId}
        className="block min-h-11 w-full rounded-md border border-line bg-surface px-3 py-2 text-base text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-surface-muted"
      />
    </div>
  );
}
