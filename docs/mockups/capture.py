"""Captura pantallas reales de AirbnPets (localhost) en tema oscuro y claro."""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:5173'
OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
PASSWORD = 'Prueba123@'  # contraseña de las cuentas del seed

CAREGIVER_ID = json.loads(__import__('urllib.request').request.urlopen('http://localhost:3000/api/caregivers').read())[0]['id']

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
        ('dueno-config', '/settings', 'Configuración'),
    ]),
    ('cuidador1@prueba.com', [
        ('cuidador-panel', '/dashboard', 'Panel del cuidador'),
        ('cuidador-solicitudes', '/my-bookings', 'Solicitudes de reserva'),
        ('cuidador-perfil', '/caregiver-profile', 'Perfil de cuidador y galería'),
    ]),
    ('admin@prueba.com', [
        ('admin-resumen', '/admin', 'Administración: resumen'),
        ('admin-cuidadores', '/admin/caregivers', 'Administración: revisión de cuidadores'),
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


def shot(page, path, name):
    page.goto(BASE + path)
    page.wait_for_load_state('networkidle')
    page.wait_for_timeout(900)
    if path == '/messages':  # abrir la conversación más reciente para mostrar el chat
        page.click('a[href^="/messages/"]')
        page.wait_for_load_state('networkidle')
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
