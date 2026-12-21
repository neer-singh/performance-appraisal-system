import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Mock } from 'jest-mock';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { NotificationCenter } from '@/components/layout/NotificationCenter';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/lib/api', () => ({
  api: {
    getMyNotifications: jest.fn<() => Promise<unknown>>(),
    markNotificationRead: jest.fn<(id: string) => Promise<unknown>>(),
    markAllNotificationsRead: jest.fn<() => Promise<unknown>>(),
  },
}));
jest.mock('@microsoft/signalr', () => {
  const connection = {
    state: 'Connected',
    on: jest.fn(),
    onreconnected: jest.fn(),
    onclose: jest.fn(),
    start: jest.fn().mockImplementation(() => Promise.resolve()),
    stop: jest.fn().mockImplementation(() => Promise.resolve()),
  };
  const builder = jest.fn().mockImplementation(() => ({
    withUrl: jest.fn().mockReturnThis(),
    withAutomaticReconnect: jest.fn().mockReturnThis(),
    configureLogging: jest.fn().mockReturnThis(),
    build: () => connection,
  }));
  return {
    HubConnectionBuilder: builder,
    HubConnectionState: { Connected: 'Connected' },
    LogLevel: { Warning: 3 },
    __connection: connection,
  };
});

const mockUseAuth = jest.mocked(useAuth);
const mockApi = (
  jest.requireMock('@/lib/api') as {
    api: {
      getMyNotifications: Mock<() => Promise<unknown>>;
      markNotificationRead: Mock<(id: string) => Promise<unknown>>;
      markAllNotificationsRead: Mock<() => Promise<unknown>>;
    };
  }
).api;
const signalr = jest.requireMock('@microsoft/signalr') as {
  HubConnectionBuilder: Mock<() => unknown>;
  __connection: {
    on: Mock<(...args: unknown[]) => unknown>;
    onreconnected: Mock<(...args: unknown[]) => unknown>;
    onclose: Mock<(...args: unknown[]) => unknown>;
    start: Mock<() => Promise<unknown>>;
    stop: Mock<() => Promise<unknown>>;
  };
};

const notification = {
  id: 'notice-1',
  recipientEmail: 'employee@example.test',
  eventType: 'ReviewSubmitted',
  subject: 'Review update',
  headline: 'Review submitted',
  body: 'Your review was submitted.',
  correlationId: 'corr-1',
  isRead: false,
  createdAtUtc: '2026-03-05T13:04:00.000Z',
};

afterEach(() => {
  mockUseAuth.mockReset();
  mockApi.getMyNotifications.mockReset();
  mockApi.markNotificationRead.mockReset();
  mockApi.markAllNotificationsRead.mockReset();
  signalr.HubConnectionBuilder.mockClear();
});

function renderWithQueries() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotificationCenter />
    </QueryClientProvider>,
  );
}

describe('NotificationCenter', () => {
  it('subscribes to push events, deduplicates updates, and marks notifications read', async () => {
    const user = userEvent.setup();
    mockApi.getMyNotifications.mockResolvedValue({ items: [notification], unreadCount: 1 });
    mockApi.markNotificationRead.mockResolvedValue(undefined);
    mockApi.markAllNotificationsRead.mockResolvedValue({ marked: 1 });
    mockUseAuth.mockReturnValue({
      selectedUserId: 'employee-1',
    } as never);

    const { unmount } = renderWithQueries();
    const open = await screen.findByRole('button', { name: 'Notifications (1 unread)' });
    await waitFor(() => {
      expect(signalr.__connection.start).toHaveBeenCalledTimes(1);
      expect(open.querySelector('[title="SignalR live notifications connected"]')).toBeInTheDocument();
    });

    const receive = signalr.__connection.on.mock.calls.find(
      ([event]) => event === 'ReceiveNotification',
    )?.[1] as ((item: typeof notification) => void) | undefined;
    expect(receive).toBeDefined();
    await act(async () => receive?.({ ...notification, id: 'notice-2', headline: 'Calibration completed' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Calibration completed');
    expect(await screen.findByRole('button', { name: 'Notifications (2 unread)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dismiss notification toast' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Notifications (2 unread)' }));
    expect(await screen.findByText('Review submitted')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Review submitted/i }));
    await waitFor(() => expect(mockApi.markNotificationRead).toHaveBeenCalledWith('notice-1'));
    await user.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(mockApi.markAllNotificationsRead).toHaveBeenCalledTimes(1));

    const close = signalr.__connection.onclose.mock.calls[0][0] as () => void;
    act(() => close());
    expect(screen.getByText('Showing your saved inbox')).toBeInTheDocument();
    unmount();
    expect(signalr.__connection.stop).toHaveBeenCalled();
  });

  it('shows an empty inbox when live updates cannot start, then recovers on reconnect', async () => {
    const user = userEvent.setup();
    mockApi.getMyNotifications.mockResolvedValue({ items: [], unreadCount: 0 });
    signalr.__connection.start.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    signalr.__connection.onreconnected.mockClear();
    mockUseAuth.mockReturnValue({ selectedUserId: 'employee-1' } as never);

    renderWithQueries();
    await user.click(await screen.findByRole('button', { name: 'Notifications (0 unread)' }));
    expect(await screen.findByText(/No notifications yet/)).toBeInTheDocument();
    const reconnected = signalr.__connection.onreconnected.mock.calls[0][0] as () => void;
    act(() => reconnected());
    expect(screen.getByText('New ones appear as they happen')).toBeInTheDocument();
  });

  it('does not connect without a signed-in user and leaves read items alone', async () => {
    mockUseAuth.mockReturnValue({ selectedUserId: '' } as never);
    renderWithQueries();
    expect(screen.getByRole('button', { name: 'Notifications (0 unread)' })).toBeInTheDocument();
    expect(signalr.HubConnectionBuilder).not.toHaveBeenCalled();
  });

  it('does not re-mark a notification that is already read', async () => {
    const user = userEvent.setup();
    mockApi.getMyNotifications.mockResolvedValue({
      items: [{ ...notification, isRead: true }],
      unreadCount: 0,
    });
    mockUseAuth.mockReturnValue({ selectedUserId: 'employee-1' } as never);

    renderWithQueries();
    await user.click(await screen.findByRole('button', { name: 'Notifications (0 unread)' }));
    await user.click(await screen.findByRole('button', { name: /Review submitted/i }));
    expect(mockApi.markNotificationRead).not.toHaveBeenCalled();
    // An unknown kind stays where it is; a known kind opens its page.
    expect(window.location.hash).toBe('');
  });

  it('opens the page a notification is about', async () => {
    window.location.hash = '';
    const user = userEvent.setup();
    mockApi.getMyNotifications.mockResolvedValue({
      items: [
        {
          ...notification,
          eventType: 'FeedbackRequested',
          isRead: true,
        },
      ],
      unreadCount: 0,
    });
    mockUseAuth.mockReturnValue({ selectedUserId: 'employee-1' } as never);

    renderWithQueries();
    await user.click(await screen.findByRole('button', { name: 'Notifications (0 unread)' }));
    await user.click(await screen.findByRole('button', { name: /Review submitted/i }));
    expect(window.location.hash).toBe('#feedback-360');
    window.location.hash = '';
  });
});
