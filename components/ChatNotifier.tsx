'use client';

import { useEffect, useRef } from 'react';
import { useChatStore } from '../store/useChatStore';
import { useTaskStore } from '../store/useTaskStore';
import { openAppUrl } from './InAppBanner';

// The open app's own watch for new chat messages — so a message is noticed even when push does not
// arrive. "Når man er inne i chatten i en annen fane, og når man er inne i chatten, det burde være
// noen form for notifikasjon, så man ikke misser. For det er flere ganger vi ikke har fått
// notifikasjon" (2026-11-30).
//
// Before this, everything hung on push: the in-app banner appeared only when the service worker
// handed a push to a focused tab, and the system notification only when this browser had a working
// push subscription. A browser that never subscribed, a subscription that had died, or a push that
// came late left nothing but a red number that the 30 s poll updated. Now, independent of push:
//   - every 10 s it asks the server what arrived for me (app/api/me/chat-activity);
//   - in front: a banner (InAppBanner, via `siqt-local-notify`), unless the message is in the
//     conversation already on screen. A push for the same message shows the same banner, and
//     InAppBanner drops the second;
//   - in the background (another tab, another window, minimised): a system notification, but only
//     when this browser has no push subscription — with one, the push already shows it, and two
//     would be one too many. Both carry the conversation as their tag, so they would replace each
//     other anyway;
//   - the tab title carries the unread count, "(3) Siqt", and an installed app's icon gets the
//     badge (navigator.setAppBadge) — so a background tab shows there is something even after the
//     notification has gone.
// New activity also refetches the conversation lists, so the red counts move at once rather than on
// the next 30 s poll.

const POLL_MS = 10_000;
const TITLE_PREFIX = /^\(\d+\+?\) /;

type Item = { id: string; channelId: string; title: string; body: string; url: string };

function conversationOnScreen(channelId: string): boolean {
  if (document.hidden || !document.hasFocus()) return false;
  return useTaskStore.getState().activeView === 'chat' && useChatStore.getState().activeChannelId === channelId;
}

async function hasPushSubscription(): Promise<boolean> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    return !!(await reg?.pushManager?.getSubscription());
  } catch {
    return false;
  }
}

async function showSystemNotification(item: Item) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  if (await hasPushSubscription()) return;
  const options = { body: item.body, tag: item.url, renotify: true, data: { url: item.url } } as NotificationOptions;
  try {
    // Through the service worker where there is one, so a click goes through its notificationclick
    // (focus this tab, open the conversation) like a push's would.
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(item.title, options);
      return;
    }
  } catch {
    // Fall through to a page notification.
  }
  try {
    const n = new Notification(item.title, options);
    n.onclick = () => {
      window.focus();
      openAppUrl(item.url);
      n.close();
    };
  } catch {
    // Some browsers (Android Chrome) allow notifications only through a service worker.
  }
}

export default function ChatNotifier({ unread, enabled }: { unread: number; enabled: boolean }) {
  const sinceRef = useRef<string | null>(null);
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let busy = false;
    const poll = async () => {
      if (busy) return;
      busy = true;
      try {
        const q = sinceRef.current ? `?since=${encodeURIComponent(sinceRef.current)}` : '';
        const res = await fetch(`/api/me/chat-activity${q}`, { cache: 'no-store' });
        if (!res.ok || stopped) return;
        const data = (await res.json()) as { now: string; items: Item[] };
        sinceRef.current = data.now;
        const fresh = data.items.filter((i) => !seenRef.current.has(i.id));
        for (const i of fresh) seenRef.current.add(i.id);
        if (seenRef.current.size > 500) seenRef.current = new Set([...seenRef.current].slice(-200));
        if (fresh.length === 0) return;

        // Counts and lists up to date now, not in up to 30 s.
        const chat = useChatStore.getState();
        void chat.fetchDMs();
        const ws = useTaskStore.getState().activeWorkspaceId;
        if (ws) void chat.fetchChannels(ws);

        const background = document.hidden || !document.hasFocus();
        // One per conversation: the newest message in each.
        const latest = new Map<string, Item>();
        for (const i of fresh) latest.set(i.channelId, i);
        for (const item of latest.values()) {
          if (background) void showSystemNotification(item);
          else if (!conversationOnScreen(item.channelId)) {
            window.dispatchEvent(new CustomEvent('siqt-local-notify', { detail: { title: item.title, body: item.body, url: item.url } }));
          }
        }
      } catch {
        // A failed poll is retried in ten seconds.
      } finally {
        busy = false;
      }
    };
    void poll();
    const interval = window.setInterval(() => void poll(), POLL_MS);
    // Coming back to the tab catches up at once rather than at the next tick.
    const onVisible = () => {
      if (!document.hidden) void poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      stopped = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [enabled]);

  // "(3) Siqt" in the tab, and the badge on an installed app's icon.
  useEffect(() => {
    const base = document.title.replace(TITLE_PREFIX, '') || 'Siqt';
    document.title = unread > 0 ? `(${unread > 99 ? '99+' : unread}) ${base}` : base;
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    try {
      if (unread > 0) void nav.setAppBadge?.(unread).catch(() => {});
      else void nav.clearAppBadge?.().catch(() => {});
    } catch {
      // Not supported here.
    }
  }, [unread]);

  return null;
}
