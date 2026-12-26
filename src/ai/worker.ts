import { answer, type AiRequest, type AiResponse } from './protocol.ts';

self.onmessage = (e: MessageEvent<AiRequest>) => {
  const res: AiResponse = { id: e.data.id };
  try {
    res.answer = answer(e.data);
  } catch (err) {
    res.error = String(err);
  }
  (self as unknown as { postMessage(m: AiResponse): void }).postMessage(res);
};
