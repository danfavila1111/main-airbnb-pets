import { Check, X } from 'lucide-react'
import { PASSWORD_RULES, passwordScore } from '../../utils/validators'

const LEVELS = [
  { label: 'Muy débil', color: 'bg-red-500', text: 'text-red-400' },
  { label: 'Muy débil', color: 'bg-red-500', text: 'text-red-400' },
  { label: 'Débil', color: 'bg-orange-500', text: 'text-orange-400' },
  { label: 'Regular', color: 'bg-amber-500', text: 'text-amber-400' },
  { label: 'Buena', color: 'bg-lime-500', text: 'text-lime-400' },
  { label: 'Segura', color: 'bg-emerald-500', text: 'text-emerald-400' },
]

const PasswordStrength = ({ password }) => {
  if (!password) return null
  const score = passwordScore(password)
  const level = LEVELS[score]

  return (
    <div className="mt-3 space-y-3 animate-fade-in">
      <div>
        <div className="flex gap-1">
          {PASSWORD_RULES.map((_, i) => (
            <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i < score ? level.color : 'bg-line'}`} />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-xs">
          <span className={`font-medium ${level.text}`}>{level.label}</span>
          <span className="text-muted">{score}/{PASSWORD_RULES.length} requisitos</span>
        </div>
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5">
        {PASSWORD_RULES.map(rule => {
          const ok = rule.test(password)
          return (
            <li key={rule.id} className={`flex items-center gap-1.5 text-xs transition-colors ${ok ? 'text-emerald-400' : 'text-muted'}`}>
              {ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5 opacity-60" />}
              {rule.label}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default PasswordStrength
