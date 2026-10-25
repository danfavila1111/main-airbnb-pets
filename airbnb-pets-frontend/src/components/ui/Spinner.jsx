const Spinner = ({ className = 'h-4 w-4' }) => (
  <span
    role="status"
    aria-label="Cargando"
    className={`inline-block rounded-full border-2 border-current border-t-transparent animate-spin ${className}`}
  />
)

export const FullPageSpinner = () => (
  <div className="min-h-screen flex items-center justify-center bg-base">
    <Spinner className="h-8 w-8 text-brand-500" />
  </div>
)

export default Spinner
