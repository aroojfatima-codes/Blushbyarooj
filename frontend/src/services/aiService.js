import axios from 'axios';
import { AI_URL } from '../utils/constants';
import { readStore, writeStore } from '../utils/helpers';

const ai = axios.create({ baseURL: `${AI_URL}/v1`, timeout: 90000 });
const PASS = 'roojieeGuest';

// Signed-in shoppers use their own session. Everyone else gets a guest pass that can only see public things.
const token = async (fresh) => {
  const mine = readStore('user', null)?.token;
  if (mine) return mine;
  const saved = !fresh && readStore(PASS, null, window.sessionStorage);
  if (saved) return saved;
  const { data } = await ai.post('/session');
  writeStore(PASS, data.token, window.sessionStorage);
  return data.token;
};

const call = async (method, url, body, fresh) => {
  try {
    const { data } = await ai.request({ method, url, data: body, headers: { Authorization: `Bearer ${await token(fresh)}` } });
    return data;
  } catch (error) {
    const { response } = error;
    if (response?.status === 401) {
      if (readStore('user', null)?.token) window.dispatchEvent(new Event('session-expired'));
      else if (!fresh) return call(method, url, body, true);
    }
    const failed = new Error(
      response?.data?.error?.message ||
        (navigator.onLine ? 'Roojiee AI is not answering right now. The rest of the shop still works.' : 'You are offline. Check your connection, then try again.')
    );
    failed.status = response?.status;
    throw failed;
  }
};

export const aiService = {
  send: (message, conversationId) => call('post', '/chat', { message, conversationId }),
  history: (id) => call('get', `/conversations/${id}`),
  forget: (id) => call('delete', `/conversations/${id}`),
  confirm: (id) => call('post', `/actions/${id}/confirm`, {}),
  decline: (id) => call('post', `/actions/${id}/decline`, {}),
};
