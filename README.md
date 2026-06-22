# Lentes Chile — Tema de WordPress (Block Theme / FSE)

Tema de bloques (Full Site Editing) para un sitio de catálogo de lentes
cinematográficos, bilingüe (español / inglés vía Polylang). Este repositorio se
publica como **pieza de portafolio**: su objetivo es mostrar el trabajo de
desarrollo a medida que hice sobre un tema base, no ser un producto de venta.

> **Nota honesta sobre la autoría.** Este tema **no fue creado desde cero**. Parte
> de un tema base de WordPress.org —[The Photograph](https://superbthemes.com/the-photograph/the-photograph-info/),
> de SuperbThemes (superbaddons)— y mi aporte se "horneó" encima usando el plugin
> [Create Block Theme](https://wordpress.org/plugins/create-block-theme/). Por eso
> la carpeta es una mezcla: hay código heredado del tema base y hay código mío. Más
> abajo detallo, con la mayor precisión posible, qué es cada cosa.

---

## El aporte propio (lo que vale la pena mirar)

La pieza central del trabajo es un **catálogo dinámico de lentes** que carga el
contenido de cada "equipo" (set de lentes) **vía AJAX**, sin recargar la página,
inyectando *block patterns* de WordPress dentro de un panel. Lo interesante no es
el AJAX en sí, sino los problemas que hubo que resolver para que se viera y
funcionara bien dentro de un block theme:

- **Inyección de patterns por AJAX con render real de bloques.** El endpoint pasa el
  contenido del pattern por `the_content`, de modo que los bloques (incluido el
  *Cover* y sus bloques internos) se renderizan exactamente como en el frontend.
  Ver [`functions.php`](lentes-chile/functions.php) (acciones `lens_pattern` y las
  rutas REST `lens/v1/...`).
- **Carga de CSS/JS del carrusel inyectado.** Cuando el markup llega por AJAX, el
  plugin del carrusel (Superb Addons) no encola su JS ni su CSS. Se forzó la carga
  de los estilos de bloques (`should_load_separate_*_block_assets` en `false`,
  `wp-block-library`) y se **re-inicializa el carrusel** sobre el markup ya
  inyectado, reusando las clases exactas del plugin y acotando la lógica al panel
  del catálogo para no pisar la inicialización nativa en `/patron/`. Ver
  [`assets/js/lents-tabs.js`](lentes-chile/assets/js/lents-tabs.js) (`initCarousel`).
- **Estado y navegación del catálogo en el cliente.** Drawer responsive, estado
  persistido en `localStorage`/`sessionStorage`, sincronización con la URL
  (`?lens=`, `?cat=`) y restauración al recargar. Todo en `lents-tabs.js`.
- **Bilingüe con Polylang.** Resolución de traducciones por slug e ID en el backend
  (consulta directa a `$wpdb` para esquivar los filtros de idioma en contexto
  AJAX), reescritura de enlaces internos a sus versiones `/en/` y preservación del
  lente activo al cambiar de idioma. Ver `lc_lang_url_map()` y `lens_pattern()` en
  `functions.php`, y `patchInternalLinksForEn()` en `lents-tabs.js`.
- **Shortcodes y helpers a medida:** `lens_cats_nav` (navegación de categorías por
  slug con estado activo) y `lc_lang_switcher` (selector de idioma).

### Archivos donde está mi trabajo

| Archivo | Aporte |
|---|---|
| [`lentes-chile/functions.php`](lentes-chile/functions.php) | Endpoints AJAX/REST del catálogo, lógica Polylang, shortcodes, *enqueue* del JS y forzado de estilos de bloques. (El bloque TGMPA y la sección `SuperbThemes…ThemeEntryPoint` son heredados — ver abajo.) |
| [`lentes-chile/assets/js/lents-tabs.js`](lentes-chile/assets/js/lents-tabs.js) | Toda la lógica del catálogo: AJAX, re-init del carrusel, drawer, persistencia, idioma. |
| `lentes-chile/assets/js/ml-lens-ui.js` | Stub vacío (quedó por compatibilidad; la lógica vive en `lents-tabs.js`). |
| `lentes-chile/templates/lentes-page.html`, `lentes-categoria.html` | Plantillas a medida para las páginas de catálogo/categoría. |
| `lentes-chile/templates/blog-sidebar.html` | Contiene un prototipo temprano del markup del catálogo (`lens-layout`, `lens-nav`, `lens-panel`). |
| `lentes-chile/style.css`, `theme.json`, `styles/`, `opt/` | Personalizaciones de diseño hechas desde el Site Editor y horneadas al tema. |

> Aclaración técnica: el **markup definitivo del menú del catálogo** (las listas de
> equipos por categoría) se editó dentro de WordPress y vive como *bloques
> sincronizados* en la base de datos, no como archivos de este repo. Por eso en
> `functions.php` y `lents-tabs.js` verás referencias a IDs concretos (p. ej.
> `ref:110`, `FIRST_BY_CAT_ES = { '65mm': 432, ... }`): **están atados al contenido
> de ese sitio puntual** y no funcionarán tal cual en otra instalación. Se dejan a
> propósito para que el código se entienda completo.

---

## Lo heredado de The Photograph

Para ser transparente, esto **no** es trabajo mío y viene del tema base (o de
librerías de terceros que el tema base ya incluía):

- `lentes-chile/inc/` completo:
  - `inc/superbthemes-info-content/` — páginas de bienvenida/promoción de SuperbThemes.
  - `inc/tgm/` — librería **TGM Plugin Activation** (de terceros, GPL).
  - `inc/vendor/` — autoloader de Composer.
- La mayoría de los `patterns/*.php` (hero, content, team, testimonial, etc.) son
  patterns del tema base con mis textos/imágenes; la estructura es heredada.
- Buena parte de `parts/` (header, footer, sidebar, comments) y de las plantillas
  "estándar" (`single.html`, `archive.html`, `search.html`, `404.html`, etc.).
- El sistema de fuentes y variaciones de estilo base.

En `functions.php`, los bloques claramente heredados son el registro de TGMPA
(`lentes_chile_register_required_plugins`) y la inicialización de
`SuperbThemes\ThemeInformationContent\ThemeEntryPoint`.

---

## Estructura del repositorio

```
.
├── README.md
├── LICENSE              # GNU GPL v3 (texto canónico)
├── .gitignore
└── lentes-chile/        # El tema en sí (instalable en wp-content/themes/)
    ├── style.css
    ├── functions.php
    ├── theme.json
    ├── assets/          # JS, CSS, fuentes e imágenes
    ├── templates/       # Plantillas HTML del block theme
    ├── parts/           # Header, footer, sidebar…
    ├── patterns/        # Block patterns
    ├── styles/, opt/    # Variaciones de estilo
    └── inc/             # Código heredado del tema base / terceros
```

## Instalación (para revisar el tema)

1. Copiar la carpeta `lentes-chile/` dentro de `wp-content/themes/` de una
   instalación de WordPress 6.9+.
2. Activar el tema desde **Apariencia → Temas**.
3. Para el catálogo bilingüe completo hace falta **Polylang** y el plugin **Superb
   Addons**, además del contenido (páginas y bloques sincronizados) que vive en la
   base de datos del sitio original. Sin ese contenido, el tema se activa igual,
   pero el catálogo no tendrá datos que mostrar.

---

## Licencia y atribución

Este tema es un trabajo derivado de **The Photograph**
(© SuperbThemes / superbaddons), licenciado bajo **GNU General Public License v3 o
posterior**. En consecuencia, este proyecto se distribuye bajo la misma licencia:
**GPL v3 o posterior** (ver [`LICENSE`](LICENSE)).

- Tema base: [The Photograph](https://superbthemes.com/the-photograph/the-photograph-info/) — © SuperbThemes, GPL v3+.
- TGM Plugin Activation: © Thomas Griffin, Gary Jones, Juliette Reinders Folmer — GPL v2+.
- Fuentes (`assets/fonts/`): Inter y Cormorant Garamond bajo SIL Open Font License
  (ver los `OFL.txt` respectivos); Bebas Neue bajo su licencia correspondiente.

El código propio descrito en la sección *"El aporte propio"* es mío
(© 2025–2026) y se publica también bajo GPL v3 o posterior.
