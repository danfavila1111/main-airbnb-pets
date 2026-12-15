"""Arma el PDF de mockups de AirbnPets a partir de las capturas."""
import json, sys
from datetime import date
from pathlib import Path
from playwright.sync_api import sync_playwright

SHOTS = Path(sys.argv[1])
OUT_PDF = Path(sys.argv[2])
manifest = json.loads((SHOTS / 'manifest.json').read_text(encoding='utf-8'))

SECTIONS = {
    None: ('Visitantes', 'Lo que ve cualquier persona antes de iniciar sesión.'),
    'cliente1@prueba.com': ('Dueño de mascotas', 'Panel de quien busca y reserva el cuidado.'),
    'cuidador1@prueba.com': ('Cuidador', 'Panel de quien ofrece su espacio y su tiempo.'),
    'admin@prueba.com': ('Administración', 'Herramientas internas del equipo de AirbnPets.'),
}
DESC = {
    'inicio': 'Portada pública: propuesta de valor, tipos de mascota, localidades populares y cifras de la plataforma.',
    'cuidadores': 'Búsqueda de cuidadores aprobados con filtros por localidad, tipo de mascota y precio.',
    'detalle-cuidador': 'Perfil público: galería del espacio, tarifa, mascotas aceptadas, reseñas y botón para reservar.',
    'login': 'Ingreso con correo y contraseña. El panel izquierdo es oscuro en los dos temas.',
    'registro': 'Registro como dueño o cuidador, con validación de contraseña en vivo.',
    'dueno-panel': 'Resumen del dueño: reservas por estado, próximas reservas y accesos rápidos.',
    'dueno-mascotas': 'Mascotas registradas con foto, especie y notas de cuidado.',
    'dueno-reservas': 'Historial de reservas por estado: pagar, cancelar, calificar y abrir el chat.',
    'dueno-mensajes': 'Chat en tiempo real con el cuidador de cada reserva.',
    'dueno-reservar': 'Reserva desde el perfil del cuidador: los días no disponibles salen tachados y las fechas se eligen en el calendario. El corazón lo guarda en favoritos.',
    'dueno-favoritos': 'Cuidadores de confianza guardados con el corazón, para volver a reservar rápido.',
    'dueno-notificaciones': 'Campana con los avisos de reservas, pagos y de la plataforma, en tiempo real.',
    'dueno-config': 'Datos personales, foto de perfil, correo y seguridad de la cuenta.',
    'cuidador-panel': 'Resumen del cuidador: solicitudes pendientes, próximos cuidados y estado del perfil.',
    'cuidador-solicitudes': 'Solicitudes recibidas: confirmar, rechazar, iniciar y finalizar cada cuidado.',
    'cuidador-perfil': 'Perfil de cuidador: requisitos, documentos de verificación, tarifa y galería ordenable de hasta 8 fotos.',
    'cuidador-disponibilidad': 'Calendario: el cuidador bloquea los días en que no puede recibir mascotas.',
    'admin-resumen': 'Indicadores de la plataforma: usuarios, reservas, pagos y reembolsos.',
    'admin-cuidadores': 'Revisión de solicitudes: aprobar, rechazar marcando qué corregir, suspender o reactivar.',
    'admin-historial': 'Historial de cada solicitud: envíos, decisiones del equipo y motivos.',
    'admin-reportes': 'Reportes entre dueños y cuidadores: responder, descartar o tomar medidas.',
    'admin-usuarios': 'Gestión de cuentas: buscar, activar y desactivar usuarios.',
}

# Pantallas en el orden de captura, una entrada por pantalla (los dos temas juntos)
screens, seen = [], set()
for m in manifest:
    if m['name'] not in seen:
        seen.add(m['name'])
        screens.append(m)

uri = lambda name: (SHOTS / f'{name}.png').resolve().as_uri()
logo = ("<span class='mark'><svg viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>"
        "<circle cx='11' cy='4' r='2'/><circle cx='18' cy='8' r='2'/><circle cx='20' cy='16' r='2'/>"
        "<path d='M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z'/></svg></span>")

pages = []
pages.append(f"""
<section class='cover'>
  <div class='brand'>{logo}<span class='word'>Airbn<b>Pets</b></span></div>
  <h1>Mockups de la plataforma</h1>
  <p class='lead'>Pantallas reales de la aplicación web, en tema oscuro y tema claro, para visitantes, dueños de mascotas, cuidadores y administradores.</p>
  <p class='meta'>Bogotá · {date.today().strftime('%d/%m/%Y')} · {len(screens)} pantallas de escritorio y 3 de móvil</p>
  <p class='slogan'>Cuidado de confianza, a la vuelta de la esquina.</p>
</section>""")

toc, n, last = [], 3, object()
for s in screens:
    if s['account'] != last:
        last = s['account']
        toc.append(f"<li class='sec'>{SECTIONS[last][0]}</li>")
    toc.append(f"<li><span>{s['title']}</span><i>{n}</i></li>")
    n += 1
toc.append(f"<li class='sec'>Móvil</li><li><span>Inicio, búsqueda y panel en el celular</span><i>{n}</i></li>")
pages.append(f"<section class='toc'><h2>Contenido</h2><ul>{''.join(toc)}</ul></section>")

for i, s in enumerate(screens, start=3):
    sec = SECTIONS[s['account']]
    pages.append(f"""
<section class='screen'>
  <header><span class='kicker'>{sec[0]}</span><h2>{s['title']}</h2><p>{DESC.get(s['name'], '')}</p></header>
  <div class='pair'>
    <figure><img src='{uri(s['name'] + '-dark')}'><figcaption>Tema oscuro</figcaption></figure>
    <figure><img src='{uri(s['name'] + '-light')}'><figcaption>Tema claro</figcaption></figure>
  </div>
  <footer>AirbnPets · Mockups de la plataforma<span>{i}</span></footer>
</section>""")

phones = ''.join(
    f"<figure class='phone'><img src='{uri(f'm-{k}-{t}')}'><figcaption>{label} · {'oscuro' if t == 'dark' else 'claro'}</figcaption></figure>"
    for k, label in (('inicio', 'Inicio'), ('cuidadores', 'Búsqueda'), ('panel', 'Panel del dueño')) for t in ('dark', 'light'))
pages.append(f"""
<section class='screen'>
  <header><span class='kicker'>Móvil</span><h2>La plataforma en el celular</h2><p>El diseño se adapta a pantallas pequeñas: la barra lateral pasa a un menú y el selector de sol y luna queda en la barra superior.</p></header>
  <div class='phones'>{phones}</div>
  <footer>AirbnPets · Mockups de la plataforma<span>{n}</span></footer>
</section>""")

html = f"""<!doctype html><html lang='es'><head><meta charset='utf-8'>
<link href='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap' rel='stylesheet'>
<style>
@page {{ size: A4 landscape; margin: 0; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; font-family: Inter, 'Segoe UI', sans-serif; color: #14142b; -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
section {{ width: 297mm; height: 210mm; page-break-after: always; position: relative; overflow: hidden; }}
.mark {{ display: inline-flex; width: 15mm; height: 15mm; border-radius: 4mm; background: linear-gradient(135deg, #8b5cf6, #6d28d9); align-items: center; justify-content: center; }}
.mark svg {{ width: 8mm; height: 8mm; }}
.cover {{ background: radial-gradient(circle at 20% 15%, #2a1366 0, #0b0b17 55%); color: #f1f1f8; padding: 30mm 28mm; }}
.brand {{ display: flex; align-items: center; gap: 5mm; }}
.word {{ font-size: 13mm; font-weight: 800; letter-spacing: -0.4mm; }}
.word b {{ color: #a78bfa; }}
.cover h1 {{ font-size: 15mm; margin: 22mm 0 6mm; letter-spacing: -0.5mm; }}
.cover .lead {{ font-size: 5mm; max-width: 200mm; color: #a3acc2; line-height: 1.5; margin: 0; }}
.cover .meta {{ margin-top: 10mm; font-size: 4mm; color: #c4b5fd; }}
.cover .slogan {{ position: absolute; bottom: 22mm; left: 28mm; font-size: 4.5mm; font-style: italic; color: #6f7a91; }}
.toc {{ padding: 22mm 28mm; background: #f6f6fb; }}
.toc h2 {{ font-size: 10mm; margin: 0 0 8mm; }}
.toc ul {{ list-style: none; padding: 0; margin: 0; columns: 2; column-gap: 20mm; }}
.toc li {{ display: flex; justify-content: space-between; font-size: 4mm; padding: 1.6mm 0; border-bottom: 0.2mm solid #e4e4ef; break-inside: avoid; }}
.toc li.sec {{ border: 0; color: #7c3aed; font-weight: 700; font-size: 3.4mm; text-transform: uppercase; letter-spacing: 0.4mm; padding-top: 5mm; }}
.toc i {{ font-style: normal; color: #6b7189; }}
.screen {{ padding: 14mm 14mm 0; background: #f6f6fb; }}
.screen header {{ height: 28mm; }}
.kicker {{ color: #7c3aed; font-weight: 700; font-size: 3.2mm; text-transform: uppercase; letter-spacing: 0.4mm; }}
.screen h2 {{ font-size: 8mm; margin: 1.5mm 0 2mm; letter-spacing: -0.2mm; }}
.screen header p {{ margin: 0; font-size: 3.7mm; color: #4b5168; max-width: 240mm; }}
.pair, .phones {{ height: 150mm; align-items: center; }}
.pair {{ display: flex; gap: 7mm; }}
.pair figure {{ margin: 0; flex: 1; }}
.pair img {{ width: 100%; border-radius: 2.5mm; border: 0.3mm solid #cfcfe0; box-shadow: 0 2mm 6mm -3mm rgba(20,20,60,0.35); display: block; }}
figcaption {{ font-size: 3.2mm; color: #6b7189; margin-top: 2.5mm; text-align: center; }}
.phones {{ display: flex; gap: 4mm; justify-content: center; }}
.phone {{ margin: 0; width: 41mm; }}
.phone img {{ width: 100%; border-radius: 5mm; border: 1.2mm solid #14142b; display: block; }}
.phone figcaption {{ font-size: 2.8mm; }}
footer {{ position: absolute; bottom: 7mm; left: 14mm; right: 14mm; display: flex; justify-content: space-between; font-size: 2.8mm; color: #6b7189; }}
</style></head><body>{''.join(pages)}</body></html>"""

html_path = SHOTS.parent / 'mockups.html'
html_path.write_text(html, encoding='utf-8')
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    page = browser.new_page()
    page.goto(html_path.resolve().as_uri())
    page.wait_for_load_state('networkidle')
    page.pdf(path=str(OUT_PDF), prefer_css_page_size=True, print_background=True)
    browser.close()
print('pdf', OUT_PDF, OUT_PDF.stat().st_size // 1024, 'KB')
