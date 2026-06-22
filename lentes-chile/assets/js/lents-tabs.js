(function () {
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function closestSafe(el, selector) { return el && (el.closest ? el.closest(selector) : null); }

  // ===== Carousel Superb Blocks: re-init tras inyección AJAX =====
  // En /patron/<slug>/ el plugin encola su propio JS y el carousel funciona solo.
  // Aquí el markup llega por AJAX dentro de [data-lens-panel] SIN ese JS, así que
  // reconectamos la navegación sobre los nodos existentes manteniendo las clases
  // exactas del plugin. Se llama SIEMPRE acotado al panel del catálogo (nunca a
  // todo el documento) para no interferir con la inicialización del plugin en /patron/.
  function initCarousel(root) {
    if (!root || root.getAttribute('data-lcInit') === '1') return;

    var track  = qs('.superb-carousel-track', root);
    var slides = qsa('.superb-carousel-slide', root);
    if (!track || slides.length === 0) return;

    root.setAttribute('data-lcInit', '1'); // guard: no inicializar dos veces

    var dots  = qsa('.superb-carousel-dot', root);
    var prev  = qs('.superb-carousel-prev', root);
    var next  = qs('.superb-carousel-next', root);
    var count = slides.length;
    var index = 0;

    function clamp(i) { return Math.max(0, Math.min(i, count - 1)); }

    function update() {
      track.style.transform = 'translateX(' + (-index * 100) + '%)';
      dots.forEach(function (d, i) {
        var on = (i === index);
        d.classList.toggle('superb-carousel-dot-active', on);
        d.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      // disabled en extremos (solo cuando NO hay autoplay con loop)
      if (!autoOn) {
        if (prev) prev.disabled = (index <= 0);
        if (next) next.disabled = (index >= count - 1);
      }
    }

    function goTo(i) { index = clamp(i); update(); }
    function step(delta) { goTo(index + delta); restartAuto(); }

    // ----- Autoplay: solo si el markup del plugin lo declara -----
    function attr() {
      for (var i = 0; i < arguments.length; i++) {
        var v = root.getAttribute(arguments[i]);
        if (v !== null && v !== '') return v;
      }
      return '';
    }
    var autoRaw = attr('data-autoplay', 'data-autoplay-enabled', 'data-auto-play');
    var autoOn  = (autoRaw === 'true' || autoRaw === '1' || autoRaw === 'yes' || autoRaw === 'on');
    var speed   = parseInt(attr('data-autoplay-speed', 'data-autoplay-delay', 'data-speed', 'data-interval'), 10);
    if (!speed || isNaN(speed) || speed < 500) speed = 4000;

    var timer = null;
    function startAuto() {
      if (!autoOn || count < 2) return;
      stopAuto();
      timer = setInterval(function () { index = (index + 1) % count; update(); }, speed);
    }
    function stopAuto() { if (timer) { clearInterval(timer); timer = null; } }
    function restartAuto() { if (autoOn) startAuto(); }

    // ----- Eventos -----
    if (prev) prev.addEventListener('click', function (e) { e.preventDefault(); step(-1); });
    if (next) next.addEventListener('click', function (e) { e.preventDefault(); step(1); });
    dots.forEach(function (d, i) {
      d.addEventListener('click', function (e) { e.preventDefault(); goTo(i); restartAuto(); });
    });
    if (autoOn) {
      root.addEventListener('mouseenter', stopAuto);
      root.addEventListener('mouseleave', startAuto);
    }

    update();
    startAuto();
  }

  function initCarousels(scope) {
    qsa('.wp-block-superb-addons-carousel', scope || document).forEach(initCarousel);
  }

  function initGroup(groupName) {
    var root = qs('[data-lens-group="' + groupName + '"]');
    if (!root || root.__lensBound) return false;
    root.__lensBound = true;

    var panel     = qs('[data-lens-panel]', root);
    var drawer    = qs('[data-lens-drawer]', root);
    var openBtn   = qs('[data-lens-open]', root);
    var backBtn   = qs('[data-lens-back]', root);
    var titleEl   = qs('[data-lens-title]', root);
    var catsLevel = qs('[data-lens-cats]', root);
    var menusLevel = qs('[data-lens-menus]', root);

    if (!panel || !drawer) return false;

    var backdrop = qs('[data-lens-backdrop]', root);
    var state = { cat: null, label: null };
    var mq = window.matchMedia('(max-width: 899px)');
    function isMobile() { return mq.matches; }

    // ===== Persistencia =====
    // La clave se separa por idioma para que el estado guardado en español no se
    // restaure en la galería inglesa (y viceversa) al entrar sin ?lens= en la URL.
    var STATE_LANG = (window.location.pathname.indexOf('/en/') === 0) ? 'en' : 'es';
    var KEY_STATE = 'lc_catalog_state_' + STATE_LANG;
    var KEY_JUMP  = 'lc_catalog_jump_id';

    function saveState(partial) {
      try {
        var prev = JSON.parse(localStorage.getItem(KEY_STATE) || '{}');
        localStorage.setItem(KEY_STATE, JSON.stringify(Object.assign({}, prev, partial, { ts: Date.now() })));
      } catch (e) {}
    }
    function loadState() {
      try { return JSON.parse(localStorage.getItem(KEY_STATE) || '{}'); }
      catch (e) { return {}; }
    }

    // ===== Helpers de URL =====
    function isEnglishPage() {
      return window.location.pathname.indexOf('/en/') === 0;
    }
    function getLangParam() {
      // Detecta idioma por ruta; es la fuente más fiable en el frontend
      return isEnglishPage() ? 'en' : 'es';
    }
    function getCatFromUrl() {
      try { return (new URL(window.location.href).searchParams.get('cat') || '').trim(); }
      catch (e) { return ''; }
    }
    function getLensFromUrl() {
      try { return (new URL(window.location.href).searchParams.get('lens') || '').trim(); }
      catch (e) { return ''; }
    }
    function setLensInUrl(slugBase) {
      if (!slugBase) return;
      try {
        var u = new URL(window.location.href);
        u.searchParams.set('lens', slugBase);
        history.replaceState(null, '', u.toString());
      } catch (e) {}
    }
    function stripCatFromUrlOnly() {
      try {
        var u = new URL(window.location.href);
        if (u.searchParams.has('cat')) u.searchParams.delete('cat');
        history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
      } catch (e) {}
    }
    function normalizeBaseSlug(slug) {
      slug = String(slug || '').trim();
      return slug.endsWith('-en') ? slug.slice(0, -3) : slug;
    }

    // ===== Helpers de UI =====
    function setCatFromItemButton(btn) {
      var ul = closestSafe(btn, 'ul.lens-nav[data-cat-menu]');
      if (!ul) return;
      var cat = ul.getAttribute('data-cat-menu');
      if (!cat) return;
      state.cat = cat;
      var catBtn = qs('[data-lens-cats] .lens-catbtn[data-cat="' + cat + '"]', root);
      state.label = catBtn ? catBtn.textContent : null;
    }

    function setActive(btn) {
      var ul = closestSafe(btn, 'ul.lens-nav');
      if (!ul) return;
      qsa('button[data-pattern-id], button[data-pattern-slug]', ul)
        .forEach(function (b) { b.classList.remove('is-active'); });
      btn.classList.add('is-active');
    }

    function clearActiveAll() {
      qsa('.lens-item.is-active', root).forEach(function (b) { b.classList.remove('is-active'); });
    }

    function findButtonById(id) {
      if (!id) return null;
      return qs('.lens-item[data-pattern-id="' + String(id) + '"]', root);
    }

    function findButtonByBaseSlug(base) {
      if (!base) return null;
      var buttons = qsa('.lens-item[data-pattern-slug]', root);
      for (var i = 0; i < buttons.length; i++) {
        var btn = buttons[i];
        if (normalizeBaseSlug(btn.getAttribute('data-pattern-slug') || '') === base) return btn;
      }
      return null;
    }

    function syncActiveButton(opts) {
      opts = opts || {};
      var id   = opts.id       ? String(opts.id) : '';
      var base = opts.slugBase ? normalizeBaseSlug(opts.slugBase) : '';
      clearActiveAll();
      var btn = findButtonById(id) || findButtonByBaseSlug(base);
      if (!btn) return false;
      setCatFromItemButton(btn);
      if (state.cat) showTeams(state.cat, state.label);
      setActive(btn);
      return true;
    }

    function showCats() {
      if (catsLevel)  catsLevel.hidden  = false;
      if (menusLevel) menusLevel.hidden = true;
      if (backBtn)    backBtn.hidden    = true;
      if (titleEl)    titleEl.textContent = 'Categorías';
    }

    function showTeams(cat, label) {
      if (catsLevel)  catsLevel.hidden  = true;
      if (menusLevel) menusLevel.hidden = false;
      if (backBtn)    backBtn.hidden    = false;
      if (titleEl)    titleEl.textContent = label || 'Equipos';
      qsa('ul.lens-nav[data-cat-menu]', menusLevel).forEach(function (ul) { ul.hidden = true; });
      var target = qs('ul.lens-nav[data-cat-menu="' + cat + '"]', menusLevel);
      if (target) target.hidden = false;
    }

    function openCategory(cat, opts) {
      opts = opts || {};
      var autoLoadFirst = opts.autoLoadFirst !== false;
      if (!cat) return false;
      var catBtn = qs('[data-lens-cats] .lens-catbtn[data-cat="' + cat + '"]', root);
      if (!catBtn) return false;
      state.cat   = cat;
      state.label = catBtn.textContent;
      showTeams(state.cat, state.label);
      if (!autoLoadFirst) clearActiveAll();
      if (autoLoadFirst) {
        var firstBtn = qs(
          'ul.lens-nav[data-cat-menu="' + cat + '"] button[data-pattern-slug], ' +
          'ul.lens-nav[data-cat-menu="' + cat + '"] button[data-pattern-id]',
          root
        );
        if (firstBtn) {
          setActive(firstBtn);
          loadPatternSmart(firstBtn); // setLensInUrl + saveState ocurren dentro
        }
      }
      // En móvil/tablet el menú queda CERRADO al entrar en un equipo; el usuario
      // lo abre manualmente con el botón. (Antes: if (isMobile()) openDrawer();)
      return true;
    }

    // ===== Carga de patrones =====
    // El slug y el ID reales vienen en la respuesta AJAX, por eso setLensInUrl
    // y saveState viven acá — no es necesario fetchSlugById por separado.
    function loadPattern(id) {
      if (!id) return;
      panel.classList.add('is-loading');

      var ajaxUrl = (window.LensPanel && window.LensPanel.ajaxUrl)
        ? window.LensPanel.ajaxUrl
        : '/wp-admin/admin-ajax.php';
      var url = new URL(ajaxUrl, window.location.origin);
      url.searchParams.set('action', 'lens_pattern');
      url.searchParams.set('id', id);
      url.searchParams.set('lang', getLangParam()); // necesario para que PHP resuelva la traducción correcta

      fetch(url.toString(), { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.json(); })
        .then(function (json) {
          if (!json || !json.success) {
            panel.innerHTML = '<p>Error al cargar.</p>';
            return;
          }
          var data = json.data || {};
          var html = data.html || '';

          syncActiveButton({ id: data.id || id, slugBase: data.slug || '' });

          var base = normalizeBaseSlug(data.slug || '');
          if (base) {
            setLensInUrl(base);
            saveState({ slugBase: base, id: String(data.id || id), cat: state.cat || null });
          } else {
            saveState({ id: String(data.id || id), cat: state.cat || null });
          }

          panel.innerHTML = '<div class="lens-render entry-content">'
            + (html.trim() ? html : '<p>Sin contenido.</p>') + '</div>';
          initCarousels(panel); // reconectar carousel(es) recién inyectados
        })
        .catch(function () { panel.innerHTML = '<p>Error al cargar el contenido.</p>'; })
        .finally(function () { panel.classList.remove('is-loading'); });
    }

    function loadPatternBySlug(slugBase) {
      if (!slugBase) return;
      panel.classList.add('is-loading');

      var ajaxUrl = (window.LensPanel && window.LensPanel.ajaxUrl)
        ? window.LensPanel.ajaxUrl
        : '/wp-admin/admin-ajax.php';
      var url = new URL(ajaxUrl, window.location.origin);
      url.searchParams.set('action', 'lens_pattern');
      url.searchParams.set('slug', slugBase);
      url.searchParams.set('lang', getLangParam());

      fetch(url.toString(), { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.json(); })
        .then(function (json) {
          if (!json || !json.success) {
            panel.innerHTML = '<p>Error al cargar.</p>';
            return;
          }
          var data = json.data || {};
          var html = data.html || '';

          syncActiveButton({ id: data.id || '', slugBase: data.slug || slugBase });

          var base = normalizeBaseSlug(data.slug || slugBase);
          if (base) {
            setLensInUrl(base);
            saveState({ slugBase: base, id: String(data.id || ''), cat: state.cat || null });
          }

          panel.innerHTML = '<div class="lens-render entry-content">'
            + (html.trim() ? html : '<p>Sin contenido.</p>') + '</div>';
          initCarousels(panel); // reconectar carousel(es) recién inyectados
        })
        .catch(function () { panel.innerHTML = '<p>Error al cargar el contenido.</p>'; })
        .finally(function () { panel.classList.remove('is-loading'); });
    }

    function loadPatternSmart(btn) {
      if (!btn) return;
      var id   = btn.getAttribute('data-pattern-id');
      var slug = btn.getAttribute('data-pattern-slug');
      if (id)   { loadPattern(id); return; }
      if (slug) { loadPatternBySlug(normalizeBaseSlug(slug)); }
    }

    function jumpToId(id) {
      if (!id) return;
      id = String(id);
      var btn = root.querySelector('.lens-item[data-pattern-id="' + id + '"]');
      if (btn) {
        setCatFromItemButton(btn);
        if (state.cat) showTeams(state.cat, state.label);
        setActive(btn);
      }
      loadPattern(id); // setLensInUrl + saveState quedan dentro de loadPattern
    }

    function restoreByBaseSlug(base) {
      if (!base) return false;
      var btn = findButtonByBaseSlug(base);
      if (!btn) return false;
      setCatFromItemButton(btn);
      if (state.cat) showTeams(state.cat, state.label);
      setActive(btn);
      var id = btn.getAttribute('data-pattern-id');
      if (id) { loadPattern(id); return true; }
      loadPatternBySlug(base);
      return true;
    }

    // ===== Drawer =====
    function openDrawer() {
      applyOffsets();
      if (!drawer) return;
      drawer.classList.add('is-open');
      drawer.setAttribute('aria-hidden', 'false');
      if (openBtn) openBtn.setAttribute('aria-expanded', 'true');
      root.classList.add('is-drawer-open');
      if (backdrop) backdrop.hidden = false;
      if (state.cat) showTeams(state.cat, state.label);
      else showCats();
    }

    function closeDrawer() {
      if (!drawer) return;
      if (!isMobile()) {
        drawer.classList.add('is-open');
        drawer.setAttribute('aria-hidden', 'false');
        if (openBtn) openBtn.setAttribute('aria-expanded', 'true');
        root.classList.add('is-drawer-open');
        if (backdrop) backdrop.hidden = true;
        return;
      }
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
      if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
      root.classList.remove('is-drawer-open');
      if (backdrop) backdrop.hidden = true;
    }

    function calcLensTop() {
      var adminBar    = document.getElementById('wpadminbar');
      var adminBottom = adminBar ? adminBar.getBoundingClientRect().bottom : 0;
      var header      = document.querySelector('header.wp-block-template-part');
      if (!header) return Math.max(adminBottom, 0);
      var headerBottom = header.getBoundingClientRect().bottom;
      if (headerBottom <= 0) headerBottom = 0;
      if (window.scrollY < 5 && headerBottom === 0) headerBottom = header.offsetHeight || 0;
      return Math.max(adminBottom, headerBottom, 0);
    }

    function applyOffsets() {
      root.style.setProperty('--lens-top', calcLensTop() + 'px');
    }

    applyOffsets();
    requestAnimationFrame(applyOffsets);
    setTimeout(applyOffsets, 50);
    setTimeout(applyOffsets, 200);
    window.addEventListener('load', applyOffsets);
    window.addEventListener('resize', applyOffsets);
    window.addEventListener('scroll', function () {
      if (drawer && drawer.classList.contains('is-open')) applyOffsets();
    }, { passive: true });

    // ===== Click handler central =====
    root.addEventListener('click', function (ev) {
      var t = ev.target;

      if (closestSafe(t, '[data-lens-backdrop]')) { ev.preventDefault(); closeDrawer(); return; }
      if (closestSafe(t, '[data-lens-open]'))     { ev.preventDefault(); openDrawer();  return; }
      if (closestSafe(t, '[data-lens-close]'))    { ev.preventDefault(); closeDrawer(); return; }

      if (closestSafe(t, '[data-lens-back]')) {
        ev.preventDefault();
        state.cat   = null;
        state.label = null;
        showCats();
        return;
      }

      var catBtn = closestSafe(t, '[data-lens-cats] .lens-catbtn[data-cat]');
      if (catBtn) {
        ev.preventDefault();
        state.cat   = catBtn.getAttribute('data-cat');
        state.label = catBtn.textContent;
        saveState({ cat: state.cat });
        showTeams(state.cat, state.label);
        return;
      }

      var itemBtn = closestSafe(t, '.lens-item');
      if (itemBtn) {
        ev.preventDefault();
        setCatFromItemButton(itemBtn);
        setActive(itemBtn);
        loadPattern(itemBtn.getAttribute('data-pattern-id')); // URL + state se manejan dentro
        if (isMobile()) closeDrawer();
        return;
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeDrawer();
    });

    // ===== Estado inicial / restore =====
    showCats();
    var initialCatFromUrl = getCatFromUrl();
    stripCatFromUrlOnly();

    function restoreOnLoad() {
      // 1) Salto desde header (categoría → primer equipo)
      var jumpId = sessionStorage.getItem(KEY_JUMP);
      if (jumpId) {
        sessionStorage.removeItem(KEY_JUMP);
        jumpToId(jumpId);
        // En móvil/tablet dejamos el menú cerrado; solo preparamos el nivel de
        // equipos para que se vea correcto cuando el usuario lo abra.
        if (isMobile() && state.cat) showTeams(state.cat, state.label);
        return;
      }

      var saved  = loadState();
      var rawLens = getLensFromUrl();

      // 2) ?lens= en URL (viene del switcher de idioma o de un enlace directo)
      if (rawLens) {
        var base = normalizeBaseSlug(rawLens);
        if (restoreByBaseSlug(base)) return;
        if (saved && saved.cat) openCategory(saved.cat, { autoLoadFirst: false });
        // Siempre cargar por slug cuando el lens viene en la URL: el PHP resuelve
        // el idioma correcto buscando primero "<slug>-en" o "<slug>" según ?lang=,
        // evitando enviar un ID del idioma equivocado al servidor.
        loadPatternBySlug(base);
        return;
      }

      // 3) ?cat= explícito en URL
      if (initialCatFromUrl) {
        openCategory(initialCatFromUrl, { autoLoadFirst: true });
        // El menú permanece cerrado en móvil/tablet al entrar en un equipo.
        return;
      }

      // 4) Slug guardado en localStorage
      if (saved && saved.slugBase) {
        if (restoreByBaseSlug(saved.slugBase)) return;
        if (saved.cat) openCategory(saved.cat, { autoLoadFirst: false });
        if (saved.id) {
          loadPattern(saved.id);
          return;
        }
        panel.innerHTML = '';
        panel.classList.add('is-loading');
        loadPatternBySlug(saved.slugBase);
        return;
      }

      // 5) Fallback por ID
      if (saved && saved.id) {
        if (saved.cat) openCategory(saved.cat, { autoLoadFirst: false });
        jumpToId(saved.id);
        return;
      }
    }

    requestAnimationFrame(restoreOnLoad);
    return true;
  }

  // ===== Init =====
  function initAll() {
    initGroup('lentes');
    // Carga inicial: acotado al panel del catálogo (normalmente vacío hasta el
    // primer AJAX). No se escanea todo el documento para no pisar la init del
    // plugin en /patron/<slug>/.
    var panel0 = qs('[data-lens-group="lentes"] [data-lens-panel]');
    if (panel0) initCarousels(panel0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }

  // Renombrar texto de los links del switcher de idioma
  document.addEventListener('DOMContentLoaded', function () {
    var scope = document.querySelector('header') || document;
    scope.querySelectorAll('.lang-item a').forEach(function (a) {
      var lang = (a.getAttribute('lang') || a.getAttribute('hreflang') || '').toLowerCase();
      if (lang.startsWith('es')) a.textContent = 'ES';
      if (lang.startsWith('en')) a.textContent = 'EN';
    });
  });

  // Switcher de idioma: preservar ?lens= al cambiar de idioma
  // Intercepta el click ANTES del navigate para agregar el slug activo a la URL de destino
  document.addEventListener('click', function (e) {
    var a = e.target.closest('.lang-item a[href]');
    if (!a) return;
    try {
      var lens = new URL(window.location.href).searchParams.get('lens') || '';
      if (!lens) return; // sin equipo activo → navegación normal
      e.preventDefault();
      var dest = new URL(a.getAttribute('href'), window.location.origin);
      dest.searchParams.set('lens', lens);
      window.location.assign(dest.toString());
    } catch (ex) {}
  }, true);

  // Cerrar el menú responsive del header al hacer click en un link
  document.addEventListener('click', function (e) {
    var link = e.target.closest('header a[href]');
    if (!link) return;
    var href = link.getAttribute('href') || '';
    if (!href || href === '#' || href.startsWith('javascript:')) return;
    if (link.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var openNav    = document.querySelector('.wp-block-navigation__responsive-container.is-menu-open');
    var openToggle = document.querySelector("header .menu-toggle[aria-expanded='true'], header button[aria-expanded='true']");
    setTimeout(function () {
      if (openNav) {
        var closeBtn = openNav.querySelector('.wp-block-navigation__responsive-container-close');
        if (closeBtn) closeBtn.click();
        else {
          openNav.classList.remove('is-menu-open');
          document.body.classList.remove('has-modal-open');
        }
      }
      if (openToggle) openToggle.click();
    }, 0);
  }, true);

  // Scroll al tope al seleccionar un equipo
  document.addEventListener('click', function (e) {
    if (e.target.closest('.lens-item')) {
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
  });

})();

// ===== HEADER: categorías → navegar a catálogo + primer equipo =====
(function () {
  var KEY_JUMP = 'lc_catalog_jump_id';

  var FIRST_BY_CAT_ES = { '65mm': 432, ff: 376, s16: 464, s35: 453, gear: 2676 };
  var FIRST_BY_CAT_EN = { '65mm': 1309, ff: 1319, s16: 1521, s35: 1523, gear: 2696 };

  var CATALOG_ES = '/catalogo/';
  var CATALOG_EN = '/en/catalogo-en/';

  function isEn() { return window.location.pathname.startsWith('/en/'); }

  // Reescribe TODOS los links internos en páginas inglesas hacia su versión EN:
  // header (categorías, home, contacto, catálogo) y la grilla de lentes del contenido
  // (/catalogo/?lens=X -> /en/catalogo-en/?lens=X). Conserva query string y hash.
  // El mapa lo provee PHP vía Polylang (window.LensPanel.urlMap); las 3 rutas base
  // quedan como respaldo por si el mapa no estuviera disponible.
  function patchInternalLinksForEn() {
    if (!isEn()) return;
    var map = (window.LensPanel && window.LensPanel.urlMap) || {};
    document.querySelectorAll('a[href]').forEach(function (a) {
      if (a.closest('.lang-item')) return; // el switcher se maneja aparte
      try {
        var u = new URL(a.getAttribute('href'), window.location.origin);
        if (u.origin !== window.location.origin) return;
        if (u.pathname.indexOf('/en/') === 0) return; // ya está en inglés

        var path = u.pathname.endsWith('/') ? u.pathname : u.pathname + '/';
        var dest = map[path];
        if (!dest) {
          if (path === '/catalogo/')      dest = CATALOG_EN;
          else if (path === '/contacto/') dest = '/en/contacto-en/';
          else if (path === '/')          dest = '/en/home-english/';
        }
        if (!dest) return;

        u.pathname = dest;
        a.setAttribute('href', u.toString()); // mantiene ?lens=, ?cat= y #hash
      } catch (e) {}
    });
  }

  function detectCatFromHref(a) {
    try {
      var cat = (new URL(a.getAttribute('href'), window.location.origin).searchParams.get('cat') || '').toLowerCase();
      if (['65mm', 'ff', 's16', 's35', 'gear'].includes(cat)) return cat;
    } catch (e) {}
    return '';
  }

  function isCatalogCategoryLink(a) {
    try {
      var u    = new URL(a.getAttribute('href'), window.location.origin);
      if (u.origin !== window.location.origin) return false;
      var path = u.pathname.endsWith('/') ? u.pathname : u.pathname + '/';
      return (path === CATALOG_ES || path === CATALOG_EN) &&
        ['65mm', 'ff', 's16', 's35', 'gear'].includes((u.searchParams.get('cat') || '').toLowerCase());
    } catch (e) { return false; }
  }

  function goCatalogAndJump(cat) {
    var id = (isEn() ? FIRST_BY_CAT_EN : FIRST_BY_CAT_ES)[cat];
    if (!id) return;
    sessionStorage.setItem(KEY_JUMP, String(id));
    window.location.assign(isEn() ? CATALOG_EN : CATALOG_ES);
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('.lang-item')) return;
    var a = e.target.closest('a[href]');
    if (!a || !isCatalogCategoryLink(a)) return;
    var cat = detectCatFromHref(a);
    if (!cat) return;
    e.preventDefault();
    goCatalogAndJump(cat);
  }, true);

  document.addEventListener('DOMContentLoaded', patchInternalLinksForEn);
})();
