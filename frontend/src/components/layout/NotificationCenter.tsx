import { useEffect, useState } from 'react';
import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import type { InAppNotificationDto, NotificationInboxResponse } from '@/types/api';
import { Drawer, Flex } from '@/components/ui';
import { Button } from '@/components/ui/Button';

function NotificationItemCard({
  item,
  onMarkRead,
}: {
  item: InAppNotificationDto;
  onMarkRead: (id: string) => void;
}) {
  const handleSelectNotificationItem = () => {
    if (!item.isRead) {
      onMarkRead(item.id);
    }
  };

  return (
    <Button
      type="button"
      onClick={handleSelectNotificationItem}
      className={`w-full cursor-pointer rounded-xl border p-3.5 text-left transition-colors ${
        item.isRead
          ? 'border-border bg-white text-muted-foreground'
          : 'border-red-200 bg-red-50/40 text-foreground'
      }`}
      variant="ghost"
    >
      <Flex direction="row" align="start" justify="between" gap="2">
        <span className="font-mono text-[10px] font-semibold text-primary uppercase">{item.eventType}</span>
        <span className="text-[10px] text-zinc-400">
          {new Date(item.createdAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </Flex>
      <Flex className="mt-1 text-xs font-bold">{item.headline}</Flex>
      <p className="mt-1 text-xs leading-relaxed">{item.body}</p>
    </Button>
  );
}

export function NotificationCenter() {
  const { selectedUserId, isPreviewMode } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [toast, setToast] = useState<InAppNotificationDto | null>(null);

  const inboxQuery = useQuery({
    queryKey: ['notifications', selectedUserId],
    queryFn: api.getMyNotifications,
    enabled: Boolean(selectedUserId) && !isPreviewMode,
    retry: false,
  });

  const canConnect = !isPreviewMode && Boolean(selectedUserId);
  const effectiveConnected = canConnect && connected;

  useEffect(() => {
    if (!canConnect || !selectedUserId) {
      return;
    }

    let disposed = false;
    const developmentIdentity = process.env.NODE_ENV !== 'production';
    const hubUrl = developmentIdentity
      ? `/api/notifications/hub?devUserId=${encodeURIComponent(selectedUserId)}`
      : '/api/notifications/hub';
    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl, developmentIdentity ? { headers: { 'X-Dev-User-Id': selectedUserId } } : {})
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
        predicate: (q) => q.queryKey[0] !== 'notifications' && q.queryKey[0] !== 'users-switcher',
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

  if (isPreviewMode) return null;

  const items = inboxQuery.data?.items ?? [];
  const unreadCount = inboxQuery.data?.unreadCount ?? 0;

  const handleOpenNotificationDrawer = () => {
    setOpen(true);
  };

  const handleCloseNotificationDrawer = () => {
    setOpen(false);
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

  return (
    <>
      <Button
        type="button"
        onClick={handleOpenNotificationDrawer}
        aria-label={`Notifications (${unreadCount} unread)`}
        className="relative inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-border bg-white px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
        variant="ghost"
      >
        <Bell className="h-4 w-4 text-muted-foreground" />
        <span
          title={
            effectiveConnected
              ? 'SignalR live notifications connected'
              : 'Connecting real-time notifications...'
          }
          className={`h-2 w-2 rounded-full ${effectiveConnected ? 'bg-emerald-500' : 'bg-zinc-300'}`}
        />
        {unreadCount > 0 && (
          <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
            {unreadCount}
          </span>
        )}
      </Button>

      {toast && (
        <Flex
          direction="row"
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-sm items-start gap-3 rounded-2xl border border-zinc-800 bg-sidebar p-4 text-white shadow-2xl"
        >
          <Bell className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <Flex direction="col" className="min-w-0 flex-1">
            <Flex className="text-xs font-bold">{toast.headline}</Flex>
            <p className="mt-0.5 text-xs text-zinc-300">{toast.body}</p>
          </Flex>
          <Button
            type="button"
            onClick={handleDismissNotificationToast}
            aria-label="Dismiss notification toast"
            className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            variant="ghost"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </Flex>
      )}

      <Drawer
        open={open}
        onClose={handleCloseNotificationDrawer}
        title={`Live Notifications (${unreadCount} unread)`}
        subtitle={connected ? 'Real-time SignalR push active' : 'Inbox synced with NotificationService'}
      >
        <Flex className="gap-3" direction="col">
          {unreadCount > 0 && (
            <Flex justify="end">
              <Button
                type="button"
                disabled={markAllMutation.isPending}
                onClick={handleMarkAllNotificationsRead}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
                variant="ghost"
              >
                <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Mark all read</span>
              </Button>
            </Flex>
          )}

          {items.length === 0 && (
            <Flex className="rounded-xl border border-border bg-muted p-4 text-xs text-muted-foreground">
              No notifications yet for this user. Workflow actions appear here instantaneously via SignalR.
            </Flex>
          )}

          {items.map((item) => (
            <NotificationItemCard key={item.id} item={item} onMarkRead={handleMarkNotificationRead} />
          ))}
        </Flex>
      </Drawer>
    </>
  );
}
