/**
 * Service-layer error type. `kind` drives the HTTP mapping in API routes;
 * `generic` errors deliberately use non-distinguishing messages so that
 * block prevention and non-enumeration stay silent (rule 6).
 */
export class RelationshipError extends Error {
  readonly kind:
    | 'not_found'
    | 'forbidden'
    | 'conflict'
    | 'invalid'
    | 'generic'
    | 'rate_limited';

  constructor(
    kind: RelationshipError['kind'],
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.kind = kind;
  }
}

export const GENERIC_UNAVAILABLE_MESSAGE =
  'That is not available right now. It may have expired or been withdrawn.';
