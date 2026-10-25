import { Link } from 'react-router-dom'
import { PawPrint } from 'lucide-react'

const Logo = ({ to = '/', size = 'md', className = '' }) => {
  const box = size === 'lg' ? 'h-10 w-10 rounded-2xl' : 'h-8 w-8 rounded-xl'
  const icon = size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'
  const text = size === 'lg' ? 'text-xl' : 'text-base'
  return (
    <Link to={to} className={`inline-flex items-center gap-2.5 ${className}`} aria-label="AirbnPets, ir al inicio">
      <span className={`${box} flex items-center justify-center bg-gradient-to-br from-brand-500 to-brand-700 shadow-glow`}>
        <PawPrint className={`${icon} text-white`} />
      </span>
      <span className={`${text} font-bold tracking-tight text-fg`}>Airbn<span className="text-brand-400">Pets</span></span>
    </Link>
  )
}

export default Logo
