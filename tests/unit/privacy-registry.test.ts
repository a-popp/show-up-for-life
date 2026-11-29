import { describe, expect, it } from 'vitest';
import {
  listDataOwners,
  registerDataOwner,
  resetDataOwners,
} from '@/server/privacy/registry';

describe('privacy data-owner registry', () => {
  it('registers and lists owners', () => {
    resetDataOwners();
    registerDataOwner({
      name: 'example',
      exportData: async () => ({ ok: true }),
    });
    expect(listDataOwners().map((owner) => owner.name)).toEqual(['example']);
    resetDataOwners();
  });

  it('rejects duplicate registrations', () => {
    resetDataOwners();
    const registration = {
      name: 'duplicate',
      exportData: async () => null,
    };
    registerDataOwner(registration);
    expect(() => registerDataOwner(registration)).toThrow();
    resetDataOwners();
  });
});
