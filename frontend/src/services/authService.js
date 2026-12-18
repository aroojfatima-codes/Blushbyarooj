import api from './api';

const body = (promise) => promise.then((response) => response.data);

export const authService = {
  register: ({ name, email, password }) => body(api.post('/auth/register', { name, email, password })),
  login: ({ email, password }) => body(api.post('/auth/login', { email, password })),
  googleLogin: (token) => body(api.post('/auth/google', { token })),
  forgotPassword: (email) => body(api.post('/auth/forgot-password', { email })),
  resetPassword: (token, password) => body(api.put(`/auth/reset-password/${token}`, { password })),
  getProfile: () => body(api.get('/auth/profile')),
  updateProfile: (changes) => body(api.put('/auth/profile', changes)),
  changePassword: (passwords) => body(api.put('/auth/password', passwords)),
};
