import { Problem } from "./store";

type Reply = { id: string; value?: unknown; code?: string };
type Channel = {
  postMessage: (message: string) => void;
  onmessage?: (event: MessageEvent<string>) => void;
};
const channel = (window as Window & { UzhavarPhone?: Channel }).UzhavarPhone;
const waiting = new Map<string, (reply: Reply) => void>();
if (channel)
  channel.onmessage = (event) => {
    const reply = JSON.parse(event.data) as Reply;
    waiting.get(reply.id)?.(reply);
  };

export const hasNativePhone = !!channel;
export function phoneCommand<T>(
  action: string,
  payload: Record<string, string> = {},
): Promise<T> {
  const bridge = channel;
  if (!bridge) return Promise.reject(new Problem("network"));
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      reject(new Problem("network"));
    }, 120000);
    waiting.set(id, (reply) => {
      clearTimeout(timer);
      waiting.delete(id);
      if (reply.code)
        reject(Object.assign(new Error(reply.code), { code: reply.code }));
      else resolve(reply.value as T);
    });
    bridge.postMessage(JSON.stringify({ id, action, ...payload }));
  });
}
