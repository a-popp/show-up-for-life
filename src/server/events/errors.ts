/**
 * Service-layer error type for events. `kind` drives the HTTP mapping in
 * API routes; `generic` errors deliberately use non-distinguishing messages
 * so that block prevention and non-enumeration stay silent (rule 6).
 */
export class EventError extends Error {
  readonly kind:
    | 'not_found'
    | 'forbidden'
    | 'conflict'
    | 'invalid'
    | 'generic'
    | 'rate_limited';

  constructor(
    kind: EventError['kind'],
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.kind = kind;
  }
}

export const GENERIC_EVENT_UNAVAILABLE_MESSAGE =
  'That event is not available. It may have been cancelled, rescheduled, or withdrawn.';
