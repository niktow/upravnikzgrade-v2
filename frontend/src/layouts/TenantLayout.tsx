import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function TenantLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-indigo-50/40">
      <header className="border-b border-indigo-200 bg-white">
        <div className="flex w-full items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-lg font-semibold text-indigo-900">Moja zgrada</h1>
            <p className="text-xs text-indigo-700">{user?.name}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="rounded-md border border-indigo-300 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-100"
          >
            Odjava
          </button>
        </div>
        <div className="w-full px-4 pb-3">
          <nav className="flex flex-wrap gap-2">
            <NavLink
              to="/tenant"
              end
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm ${isActive ? "bg-indigo-900 text-white" : "text-indigo-700 hover:bg-indigo-100"}`
              }
            >
              Kontrolna tabla
            </NavLink>
            <NavLink
              to="/tenant/racuni"
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm ${isActive ? "bg-indigo-900 text-white" : "text-indigo-700 hover:bg-indigo-100"}`
              }
            >
              Moji računi
            </NavLink>
            <NavLink
              to="/tenant/oglasi"
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm ${isActive ? "bg-indigo-900 text-white" : "text-indigo-700 hover:bg-indigo-100"}`
              }
            >
              Oglasna tabla
            </NavLink>
            <NavLink
              to="/tenant/stanje"
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm ${isActive ? "bg-indigo-900 text-white" : "text-indigo-700 hover:bg-indigo-100"}`
              }
            >
              Stanje
            </NavLink>
            <NavLink
              to="/tenant/troskovi"
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm ${isActive ? "bg-indigo-900 text-white" : "text-indigo-700 hover:bg-indigo-100"}`
              }
            >
              Zajednički troškovi
            </NavLink>
          </nav>
        </div>
      </header>
      <main className="w-full px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
