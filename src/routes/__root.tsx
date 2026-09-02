import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useNavigate,
  useLocation,
} from "@tanstack/react-router";
import { useEffect } from "react";

import appCss from "../styles.css?url";
import { MeasurementsProvider } from "@/contexts/MeasurementsContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { Toaster } from "@/components/ui/sonner";
import { AppShell } from "@/components/AppShell";

// ─── 404 ─────────────────────────────────────────────────────────────────────

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página no encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          La página que buscas no existe o fue movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Ir al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}

// ─── Error ───────────────────────────────────────────────────────────────────

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Esta página no cargó
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo salió mal. Puedes intentar recargar o volver al inicio.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Intentar de nuevo
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Ir al inicio
          </a>
        </div>
      </div>
    </div>
  );
}

// ─── Route ───────────────────────────────────────────────────────────────────

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    head: () => ({
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: "Smart Campus · Supervisión Eléctrica" },
        {
          name: "description",
          content:
            "Plataforma IoT de supervisión eléctrica multicanal — Dashboard de tesis para Smart Campus.",
        },
        { name: "author", content: "Smart Campus Thesis" },
        { property: "og:title", content: "Smart Campus · Supervisión Eléctrica" },
        {
          property: "og:description",
          content:
            "Dashboard web de instrumentación virtual para gestión energética del campus.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
      links: [{ rel: "stylesheet", href: appCss }],
    }),
    shellComponent: RootShell,
    component: RootComponent,
    notFoundComponent: NotFoundComponent,
    errorComponent: ErrorComponent,
  },
);

// ─── Shell HTML ──────────────────────────────────────────────────────────────

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

// ─── Root ────────────────────────────────────────────────────────────────────

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MeasurementsProvider>
          <AuthGuard />
          <Toaster />
        </MeasurementsProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

// ─── Auth Guard ───────────────────────────────────────────────────────────────
// Redirige a /login si no hay sesión activa.
// Rutas públicas: solo /login.

const PUBLIC_ROUTES = ["/login"];

function AuthGuard() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isPublic = PUBLIC_ROUTES.includes(location.pathname);

  useEffect(() => {
    if (!user && !isPublic) {
      navigate({ to: "/login" });
    }
    if (user && location.pathname === "/login") {
      navigate({ to: "/" });
    }
  }, [user, isPublic, location.pathname, navigate]);

  // Si no hay usuario y estamos en una ruta protegida, no renderiza nada
  // (evita el flash del layout antes del redirect)
  if (!user && !isPublic) return null;

  // En /login no muestra el AppShell (layout con sidebar)
  if (isPublic) return <Outlet />;

  return <AppShell />;
}
