"""Captura pantallas reales de AirbnPets (localhost) en tema oscuro y claro."""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:5173'
OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
PASSWORD = 'Prueba123@'  # contraseña de las cuentas del seed

CAREGIVERS = json.loads(__import__('urllib.request').request.urlopen('http://localhost:3000/api/caregivers').read())
CAREGIVER_ID = CAREGIVERS[0]['id']
# cuidador1 del seed: tiene días bloqueados (del día +25 al +27)
BLOCKED_ID = next(c['id'] for c in CAREGIVERS if c['user']['fullName'] == 'Diego Cuidador')

GROUPS = [
    (None, [
        ('inicio', '/', 'Inicio'),
        ('cuidadores', '/caregivers', 'Buscar cuidadores'),
        ('detalle-cuidador', f'/caregivers/{CAREGIVER_ID}', 'Perfil público del cuidador'),
        ('login', '/login', 'Iniciar sesión'),
        ('registro', '/register', 'Crear cuenta'),
    ]),
    ('cliente1@prueba.com', [
        ('dueno-panel', '/dashboard', 'Panel del dueño'),
        ('dueno-mascotas', '/my-pets', 'Mis mascotas'),
        ('dueno-reservas', '/my-bookings', 'Mis reservas'),
        ('dueno-mensajes', '/messages', 'Mensajes'),
        ('dueno-reservar', f'/caregivers/{BLOCKED_ID}', 'Reservar con el calendario de disponibilidad'),
        ('dueno-favoritos', '/favorites', 'Favoritos'),
        ('dueno-notificaciones', '/dashboard', 'Centro de notificaciones'),
        ('dueno-config', '/settings', 'Configuración'),
    ]),
    ('cuidador1@prueba.com', [
        ('cuidador-panel', '/dashboard', 'Panel del cuidador'),
        ('cuidador-solicitudes', '/my-bookings', 'Solicitudes de reserva'),
        ('cuidador-perfil', '/caregiver-profile', 'Perfil de cuidador y galería'),
        ('cuidador-disponibilidad', '/caregiver-profile', 'Calendario de disponibilidad'),
    ]),
    ('admin@prueba.com', [
        ('admin-resumen', '/admin', 'Administración: resumen'),
        ('admin-cuidadores', '/admin/caregivers', 'Administración: revisión de cuidadores'),
        ('admin-historial', '/admin/caregivers?status=approved', 'Administración: historial de una solicitud'),
        ('admin-reportes', '/admin/reports', 'Administración: reportes'),
        ('admin-usuarios', '/admin/users', 'Administración: usuarios'),
    ]),
]
MOBILE = [(None, '/', 'm-inicio'), (None, '/caregivers', 'm-cuidadores'), ('cliente1@prueba.com', '/dashboard', 'm-panel')]


def new_context(browser, theme, mobile=False):
    opts = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True) if mobile \
        else dict(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
    ctx = browser.new_context(**opts, locale='es-CO')
    ctx.add_init_script(f"localStorage.setItem('theme', '{theme}')")
    return ctx


def login(page, email):
    page.goto(BASE + '/login')
    page.fill('input[type=email]', email)
    page.fill('input[type=password]', PASSWORD)
    page.click('button[type=submit]')
    page.wait_for_url(lambda u: '/login' not in u, timeout=15000)


def open_bell(page):
    page.locator('aside button[aria-label^="Notificaciones"]').click()


def next_month_if_needed(scope):
    # Los días bloqueados del seed caen 25 días adelante: mostrar ese mes
    if not scope.locator('button[aria-label$="no disponible"]').count():
        scope.get_by_role('button', name='Mes siguiente').first.click()


def scroll_to_availability(page):
    page.get_by_role('heading', name='Disponibilidad').scroll_into_view_if_needed()
    page.mouse.wheel(0, -120)
    next_month_if_needed(page.locator('div.rounded-2xl', has=page.get_by_role('heading', name='Disponibilidad')))


def book_with_calendar(page):
    page.get_by_label('Mascota').select_option(index=1)
    next_month_if_needed(page)
    page.get_by_role('button', name='Mes siguiente').scroll_into_view_if_needed()
    page.mouse.wheel(0, 200)


def open_history(page):
    page.get_by_role('button', name='Historial').first.click()


# Acción antes de la captura, por nombre de pantalla (sin el tema)
ACTIONS = {
    'dueno-notificaciones': open_bell,
    'cuidador-disponibilidad': scroll_to_availability,
    'dueno-reservar': book_with_calendar,
    'admin-historial': open_history,
}


def shot(page, path, name):
    page.goto(BASE + path)
    page.wait_for_load_state('networkidle')
    page.wait_for_timeout(900)
    if path == '/messages':  # abrir la conversación más reciente para mostrar el chat
        page.click('a[href^="/messages/"]')
        page.wait_for_load_state('networkidle')
        page.wait_for_timeout(900)
    action = ACTIONS.get(name.rsplit('-', 1)[0])
    if action:
        action(page)
        page.wait_for_timeout(900)
    page.screenshot(path=str(OUT / f'{name}.png'))


manifest = []
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    for theme in ('dark', 'light'):
        for account, pages in GROUPS:
            ctx = new_context(browser, theme)
            page = ctx.new_page()
            if account:
                login(page, account)
            for name, path, title in pages:
                shot(page, path, f'{name}-{theme}')
                manifest.append({'name': name, 'theme': theme, 'title': title, 'account': account})
            ctx.close()
    for account, path, name in MOBILE:
        for theme in ('dark', 'light'):
            ctx = new_context(browser, theme, mobile=True)
            page = ctx.new_page()
            if account:
                login(page, account)
            shot(page, path, f'{name}-{theme}')
            ctx.close()
    browser.close()

(OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf-8')
print('ok', len(list(OUT.glob('*.png'))), 'capturas')
