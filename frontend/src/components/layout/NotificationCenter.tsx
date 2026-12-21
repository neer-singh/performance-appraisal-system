import { Toast } from '@/components/ui/Toast';
import { useEffect, useState } from 'react';
import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getAccessToken } from '@/lib/session';
import { api } from '@/lib/api';
import { notificationPage, timeAgo } from '@/lib/notificationLinks';
import { BadgeTone } from '@/types/enums';
import type { InAppNotificationDto, NotificationInboxResponse } from '@/types/api';
import { Badge, Flex, Popover, PopoverContent, PopoverTrigger } from '@/components/ui';
import { Button } from '@/components/ui/Button';

function NotificationItemCard({
  item,
  onMarkRead,
  onOpen,
}: {
  item: InAppNotificationDto;
  onMarkRead: (id: string) => void;
  onOpen: (eventType: string) => void;
}) {
  const handleSelectNotificationItem = () => {
    if (!item.isRead) {
      onMarkRead(item.id);
    }
    onOpen(item.eventType);
  };

  return (
    <Button
      type="button"
      onClick={handleSelectNotificationItem}
      className={`pp-notice ${item.isRead ? 'pp-card-plain' : 'pp-notice-unread'}`}
      variant="ghost"
    >
      <Flex direction="row" align="start" justify="between" gap="2">
        <span className="pp-bold-xs">{item.headline}</span>
        {!item.isRead && <Badge tone={BadgeTone.Crimson}>New</Badge>}
      </Flex>
      <p className="pp-notice-body">{item.body}</p>
      <span className="pp-notice-time">{timeAgo(item.createdAtUtc)}</span>
    </Button>
  );
}

export function NotificationCenter() {
  const { selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [toast, setToast] = useState<InAppNotificationDto | null>(null);

  const inboxQuery = useQuery({
    queryKey: ['notifications', selectedUserId],
    queryFn: api.getMyNotifications,
    enabled: Boolean(selectedUserId),
    retry: false,
  });

  const canConnect = Boolean(selectedUserId);
  const effectiveConnected = canConnect && connected;

  useEffect(() => {
    if (!canConnect || !selectedUserId) {
      return;
    }

    let disposed = false;
    const connection = new HubConnectionBuilder()
      .withUrl('/api/notifications/hub', { accessTokenFactory: () => getAccessToken() ?? '' })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('ReceiveNotification', (item: InAppNotificationDto) => {
      if (disposed) return;
      queryClient.setQueryData<NotificationInboxResponse>(['notifications', selectedUserId], (prev) => {
        const existing = prev?.items ?? [];
        const deduped = [item, ...existing.filter((n) => n.id !== item.id)].slice(0, 50);
        return { items: deduped, unreadCount: deduped.filter((n) => !n.isRead).length };
      });
      setToast(item);

      // Refresh domain queries automatically when workflow state changes arrive
      void queryClient.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== 'notifications',
      });
    });

    connection.onreconnected(() => {
      if (!disposed) setConnected(true);
    });
    connection.onclose(() => {
      if (!disposed) setConnected(false);
    });

    connection
      .start()
      .then(() => {
        if (!disposed && connection.state === HubConnectionState.Connected) {
          setConnected(true);
        }
      })
      .catch(() => {
        if (!disposed) setConnected(false);
      });

    return () => {
      disposed = true;
      setConnected(false);
      void connection.stop();
    };
  }, [canConnect, queryClient, selectedUserId]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications', selectedUserId] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications', selectedUserId] });
    },
  });

  const items = inboxQuery.data?.items ?? [];
  const unreadCount = inboxQuery.data?.unreadCount ?? 0;

  const handleNotificationPopoverChange = (next: boolean) => {
    setOpen(next);
  };

  const handleDismissNotificationToast = () => {
    setToast(null);
  };

  const handleMarkAllNotificationsRead = () => {
    markAllMutation.mutate();
  };

  const handleMarkNotificationRead = (id: string) => {
    markReadMutation.mutate(id);
  };

  const handleOpenNotificationPage = (eventType: string) => {
    const page = notificationPage(eventType);
    if (!page) return;
    setOpen(false);
    window.location.hash = page;
  };

  return (
    <Popover open={open} onOpenChange={handleNotificationPopoverChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          aria-label={`Notifications (${unreadCount} unread)`}
          variant="secondary"
          size="sm"
          className="relative"
        >
          <Bell className="pp-bell-icon" />
          <span
            title={
              effectiveConnected
                ? 'SignalR live notifications connected'
                : 'Connecting real-time notifications...'
            }
            className={`pp-live-dot ${effectiveConnected ? 'bg-emerald-500' : 'bg-zinc-300'}`}
          />
          {unreadCount > 0 && <span className="pp-bell-count">{unreadCount}</span>}
        </Button>
      </PopoverTrigger>

      {(markReadMutation.isError || markAllMutation.isError) && (
        <Toast tone="error">Could not mark the notification as read.</Toast>
      )}

      {toast && (
        <Flex direction="row" role="status" className="pp-toast">
          <Bell className="pp-toast-icon" />
          <Flex direction="col" className="pp-grow">
            <Flex className="pp-bold-xs">{toast.headline}</Flex>
            <p className="pp-toast-body">{toast.body}</p>
          </Flex>
          <Button
            type="button"
            onClick={handleDismissNotificationToast}
            aria-label="Dismiss notification toast"
            size="icon"
            variant="inverse"
          >
            <X className="pp-icon-sm" />
          </Button>
        </Flex>
      )}

      <PopoverContent className="pp-notice-popover" aria-label="Notifications">
        <Flex direction="row" align="center" justify="between" gap="2" className="pp-notice-head">
          <Flex direction="col">
            <span className="pp-card-title">Notifications ({unreadCount} unread)</span>
            <span className="pp-hint-xs">
              {connected ? 'New ones appear as they happen' : 'Showing your saved inbox'}
            </span>
          </Flex>
        </Flex>
        <Flex className="pp-notice-list" direction="col">
          {unreadCount > 0 && (
            <Flex justify="end">
              <Button
                type="button"
                disabled={markAllMutation.isPending}
                onClick={handleMarkAllNotificationsRead}
                variant="secondary"
                size="sm"
              >
                <CheckCheck className="pp-live-icon" />
                <span>Mark all as read</span>
              </Button>
            </Flex>
          )}

          {items.length === 0 && (
            <Flex className="pp-notice-empty">
              No notifications yet for this user. Updates about your goals and reviews appear here.
            </Flex>
          )}

          {items.map((item) => (
            <NotificationItemCard
              key={item.id}
              item={item}
              onMarkRead={handleMarkNotificationRead}
              onOpen={handleOpenNotificationPage}
            />
          ))}
        </Flex>
      </PopoverContent>
    </Popover>
  );
}
