/**
 * Bet777 — AuthContext
 * Shares logged-in user and balance across all pages.
 */

// TODO: provider + useAuth hook
export function AuthProvider({ children }) {
  return children;
}

export function useAuth() {
  return { user: null, balance: 0 };
}
