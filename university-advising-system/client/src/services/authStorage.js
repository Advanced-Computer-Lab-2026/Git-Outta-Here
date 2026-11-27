import { clearListState } from '../hooks/useSessionState';

const TOKEN_KEY = 'token';
const USER_KEY = 'authUser';

export function getAuthToken() {
  const tabToken = sessionStorage.getItem(TOKEN_KEY);
  if (tabToken) return tabToken;

  const legacyToken = localStorage.getItem(TOKEN_KEY);
  if (!legacyToken) return null;

  sessionStorage.setItem(TOKEN_KEY, legacyToken);
  const legacyUser = localStorage.getItem(USER_KEY);
  if (legacyUser) sessionStorage.setItem(USER_KEY, legacyUser);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  return legacyToken;
}

export function setAuthSession(token, user) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  clearListState();
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getCachedAuthUser() {
  return sessionStorage.getItem(USER_KEY);
}
