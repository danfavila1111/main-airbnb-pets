// Bandera de Colombia en SVG: el emoji 🇨🇴 no se dibuja en Windows (sale "CO" en letras).
// Sus colores son fijos por definición, en cualquier tema.
const FlagCO = ({ className = 'h-3 w-[18px]' }) => (
  <svg viewBox="0 0 6 4" className={`inline-block shrink-0 rounded-[2px] ${className}`} aria-hidden="true">
    <rect width="6" height="2" fill="#FCD116" />
    <rect y="2" width="6" height="1" fill="#003893" />
    <rect y="3" width="6" height="1" fill="#CE1126" />
  </svg>
)

export default FlagCO
