import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BlockButton } from '@/components/relationships/block-button';
import { RedeemCodeForm } from '@/components/relationships/redeem-code-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

describe('BlockButton', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('opens a dialog explaining that blocking is private', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ conflicts: [] }),
      })),
    );
    const user = userEvent.setup();
    render(<BlockButton userId="user-2" displayName="Riley" />);

    await user.click(screen.getByRole('button', { name: 'Block' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(
      screen.getByRole('heading', { name: 'Block Riley?' }),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent('never told');
    expect(dialog).not.toHaveTextContent('group responsibilities');
  });

  it('shows the governance-conflict warning when roles are shared', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          conflicts: [
            {
              groupId: 'group-1',
              groupName: 'Book Club',
              blockerRole: 'owner',
              targetRole: 'admin',
            },
          ],
        }),
      })),
    );
    const user = userEvent.setup();
    render(<BlockButton userId="user-2" displayName="Riley" />);

    await user.click(screen.getByRole('button', { name: 'Block' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('You share group responsibilities');
    expect(dialog).toHaveTextContent('Book Club');
    expect(dialog).toHaveTextContent('They will remain in these groups');
    expect(dialog).toHaveTextContent('may suggest to them that you blocked');
  });

  it('confirms the block through the API', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        ({
          ok: true,
          json: async () => ({ conflicts: [] }),
        }) as Response,
    );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<BlockButton userId="user-2" displayName="Riley" />);

    await user.click(screen.getByRole('button', { name: 'Block' }));
    await user.click(await screen.findByRole('button', { name: 'Block them' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => url === '/api/blocks' && init?.method === 'POST',
        ),
      ).toBe(true);
    });
  });

  it('can be dismissed without blocking', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        ({
          ok: true,
          json: async () => ({ conflicts: [] }),
        }) as Response,
    );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<BlockButton userId="user-2" displayName="Riley" />);

    await user.click(screen.getByRole('button', { name: 'Block' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/blocks')).toBe(
      false,
    );
  });
});

describe('RedeemCodeForm', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('submits the code and confirms the new friendship', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({}),
      })),
    );
    const user = userEvent.setup();
    render(<RedeemCodeForm />);

    await user.type(screen.getByLabelText(/Friend code/), 'ABCD2345');
    await user.click(screen.getByRole('button', { name: 'Use code' }));

    expect(await screen.findByText('You are now friends.')).toBeInTheDocument();
  });

  it('surfaces the server message when the code fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        json: async () => ({ message: 'That code has expired.' }),
      })),
    );
    const user = userEvent.setup();
    render(<RedeemCodeForm />);

    await user.type(screen.getByLabelText(/Friend code/), 'ABCD2345');
    await user.click(screen.getByRole('button', { name: 'Use code' }));

    expect(
      await screen.findByText('That code has expired.'),
    ).toBeInTheDocument();
  });
});
