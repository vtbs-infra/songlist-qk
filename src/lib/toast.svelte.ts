import { untrack } from 'svelte';

export type ToastTone = 'default' | 'success' | 'error';

export interface ToastItem {
  id: number;
  slot?: string;
  message: string;
  tone: ToastTone;
}

let nextId = 1;
let items = $state<ToastItem[]>([]);
const timers = new Map<number, ReturnType<typeof setTimeout>>();

const removeToast = (id: number) => {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  untrack(() => {
    items = items.filter((item) => item.id !== id);
  });
};

const push = (message: string, tone: ToastTone = 'default', duration = 2600, slot?: string) => {
  untrack(() => {
    if (slot) {
      const existing = items.filter((item) => item.slot === slot);
      for (const item of existing) {
        const t = timers.get(item.id);
        if (t) clearTimeout(t);
        timers.delete(item.id);
      }
      items = items.filter((item) => item.slot !== slot);
    }

    const id = nextId++;
    items = [...items.slice(-2), { id, slot, message, tone }];
    const timer = setTimeout(() => removeToast(id), duration);
    timers.set(id, timer);
  });
};

export const toast = {
  get list() {
    return items;
  },
  show(message: string, slot?: string) {
    push(message, 'default', 2200, slot);
  },
  copied(message: string) {
    push(message, 'success', 2000, 'copy');
  },
  success(message: string, slot?: string) {
    push(message, 'success', 2800, slot);
  },
  error(message: string, slot?: string) {
    push(message, 'error', 3800, slot);
  },
  dismiss(id: number) {
    removeToast(id);
  }
};
