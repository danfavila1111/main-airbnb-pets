import { FlaskConical } from 'lucide-react'

// Cuentas creadas por `npm run seed` en el backend (prisma/seed.js).
// Este componente solo se renderiza en desarrollo (import.meta.env.DEV).
const TEST_PASSWORD = 'Prueba123@'
const ACCOUNTS = [
  { email: 'cliente1@prueba.com', label: 'Cliente 1' },
  { email: 'cliente2@prueba.com', label: 'Cliente 2' },
  { email: 'cliente3@prueba.com', label: 'Cliente 3' },
  { email: 'cuidador1@prueba.com', label: 'Cuidador 1' },
  { email: 'cuidador2@prueba.com', label: 'Cuidador 2' },
  { email: 'cuidador3@prueba.com', label: 'Cuidador 3' },
  { email: 'cuidador4@prueba.com', label: 'Cuidador 4 (en revisión)' },
  { email: 'admin@prueba.com', label: 'Administrador' },
]

const DevQuickLogin = ({ onPick, disabled }) => (
  <div className="mt-8 rounded-2xl border border-dashed border-amber-500/30 bg-amber-500/5 p-4">
    <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-amber-300">
      <FlaskConical className="h-4 w-4" /> Acceso rápido de prueba (solo en desarrollo)
    </p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {ACCOUNTS.map(a => (
        <button
          key={a.email}
          type="button"
          disabled={disabled}
          onClick={() => onPick(a.email, TEST_PASSWORD)}
          title={a.email}
          className="rounded-lg border border-line bg-card px-2 py-2 text-xs font-medium text-soft transition hover:border-amber-500/40 hover:text-fg disabled:opacity-50"
        >
          {a.label}
        </button>
      ))}
    </div>
    <p className="mt-3 text-[11px] text-muted">Contraseña de todas: {TEST_PASSWORD} · Recrea los datos con <code>npm run seed -- --reset</code></p>
  </div>
)

export default DevQuickLogin
