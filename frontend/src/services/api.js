import axios from 'axios';
import { API_URL } from '../utils/constants';
import { readStore } from '../utils/helpers';

const api = axios.create({ baseURL: API_URL, timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = readStore('user', null)?.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Every failed request leaves here with `error.message` ready to show a shopper
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const { response, config } = error;

    if (!response) {
      error.message = navigator.onLine
        ? 'The store is not responding. Wait a moment, then try again.'
        : 'You are offline. Check your connection, then try again.';
    } else {
      error.message = response.data?.message || 'Something went wrong. Please try again.';
      error.field = response.data?.field;
      error.status = response.status;
      // Only a signed-in request can have an expired session. A wrong password must
      // not reload the page, or the shopper never sees what went wrong.
      if (response.status === 401 && config.headers?.Authorization) {
        window.dispatchEvent(new Event('session-expired'));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
