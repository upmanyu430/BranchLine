import type { BuildState } from '../types/github';

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!notificationsSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendBuildTransitionNotification(
  fullName: string,
  prevState: BuildState | undefined,
  nextState: BuildState,
) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  if (!prevState || prevState === nextState) return;

  let title = '';
  let body = '';

  if (nextState === 'failed' && (prevState === 'passing' || prevState === 'building')) {
    title = `Build failed · ${fullName}`;
    body = `CI status transitioned from ${prevState} to failed.`;
  } else if (nextState === 'passing' && (prevState === 'failed' || prevState === 'building')) {
    title = `Build passing · ${fullName}`;
    body = `CI status transitioned from ${prevState} to passing.`;
  } else {
    return;
  }

  try {
    new Notification(title, { body, tag: `branchline-build:${fullName.toLowerCase()}` });
  } catch {
    // Some browsers block Notification calls outside a user click.
  }
}
