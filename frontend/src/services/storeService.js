import api from './api';
import { cached } from './cache';

const body = (promise) => promise.then((response) => response.data);

export const storeService = {
  getConfig: () => cached('/config', () => body(api.get('/config'))),
  sendMessage: (message) => body(api.post('/messages', message)),

  // Admin
  getMessages: () => body(api.get('/messages')),
  setResolved: (id, isResolved) => body(api.put(`/messages/${id}`, { isResolved })),
};
