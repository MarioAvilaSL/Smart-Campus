import { createContext, useContext, useState, useCallback, ReactNode } from "react";

// ─── Tipos ───────────────────────────────────────────────────────────────────

export type UserRole = "admin" | "viewer";

export interface AppUser {
  id: number;
  username: string;
  role: UserRole;
}

interface AuthContextType {
  user: AppUser | null;
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
}

// ─── Context ─────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextType | null>(null);

// ─── Provider ────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const stored = localStorage.getItem("sc_user");
      return stored ? (JSON.parse(stored) as AppUser) : null;
    } catch {
      return null;
    }
  });

  const login = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });

        if (res.status === 401) {
          return { ok: false, error: "Usuario o contraseña incorrectos" };
        }
        if (!res.ok) {
          return { ok: false, error: `Error del servidor (${res.status})` };
        }

        const data = await res.json();
        const loggedUser = data.user as AppUser;
        setUser(loggedUser);
        localStorage.setItem("sc_user", JSON.stringify(loggedUser));
        return { ok: true };
      } catch (e) {
        return { ok: false, error: "No se pudo conectar con el servidor" };
      }
    },
    [],
  );

  const logout = useCallback(() => {
    setUser(null);
    localStorage.removeItem("sc_user");
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
