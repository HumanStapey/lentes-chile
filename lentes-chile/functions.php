<?php
add_action('wp_ajax_nopriv_lens_ping', 'lens_ajax_ping');
add_action('wp_ajax_lens_ping', 'lens_ajax_ping');

function lens_ajax_ping() {
  wp_send_json_success(['pong' => true, 'theme' => wp_get_theme()->get('Name')]);
}

add_action('wp_ajax_nopriv_lens_pattern', 'lens_ajax_pattern');
add_action('wp_ajax_lens_pattern', 'lens_ajax_pattern');

function lens_ajax_pattern() {
  $slug = isset($_REQUEST['slug']) ? sanitize_title(wp_unslash($_REQUEST['slug'])) : '';
  $id   = isset($_REQUEST['id']) ? absint($_REQUEST['id']) : 0;

  $allowed_types = ['patron', 'wp_block'];
  $post = null;

  // Idioma: el JS siempre envía ?lang=es|en detectado por ruta,
  // con fallback a pll_current_language para contextos sin ese param.
  $lang = isset($_REQUEST['lang']) ? sanitize_key(wp_unslash($_REQUEST['lang'])) : '';
  if (!$lang && function_exists('pll_current_language')) {
    $lang = pll_current_language('slug');
  }

  if ($slug) {
    // Búsqueda directa en $wpdb para evitar que los filtros de idioma de Polylang
    // (que se aplican sobre WP_Query / get_page_by_path según el contexto del AJAX)
    // devuelvan null al buscar un post de otro idioma.
    global $wpdb;

    $try_slugs = ($lang === 'en')
      ? [$slug . '-en', $slug]   // EN: primero el slug traducido, fallback al base
      : [$slug, $slug . '-en'];  // ES: primero el base, fallback al traducido

    foreach ($try_slugs as $try_slug) {
      foreach ($allowed_types as $pt) {
        $post_id = (int) $wpdb->get_var($wpdb->prepare(
          "SELECT ID FROM {$wpdb->posts}
           WHERE post_name = %s AND post_type = %s AND post_status = 'publish'
           LIMIT 1",
          $try_slug,
          $pt
        ));
        if ($post_id) {
          $post = get_post($post_id);
          if ($post) break 2;
        }
      }
    }

    if (!$post) {
      wp_send_json_error(['message' => 'Not found', 'slug' => $slug, 'lang' => $lang], 404);
    }
  } else {
    if (!$id) {
      wp_send_json_error(['message' => 'Missing id or slug'], 400);
    }

    $post = get_post($id);
    if (!$post) {
      wp_send_json_error(['message' => 'Not found', 'id' => $id], 404);
    }

    // Resolver traducción Polylang cuando se busca por ID:
    // permite que el mismo ID del patrón ES devuelva el patrón EN en la página inglesa.
    if ($lang && function_exists('pll_get_post')) {
      $tr_id = pll_get_post((int) $post->ID, $lang);
      if ($tr_id && $tr_id !== (int) $post->ID) {
        $tr_post = get_post($tr_id);
        if ($tr_post) $post = $tr_post;
      }
    }

    if (!in_array($post->post_type, $allowed_types, true)) {
      wp_send_json_error(['message' => 'Invalid post type', 'post_type' => $post->post_type], 400);
    }
  }

  // publicados si no está logueado
  if (!is_user_logged_in() && $post->post_status !== 'publish') {
    wp_send_json_error(['message' => 'Not public', 'status' => $post->post_status], 403);
  }

  // Render
  $html = apply_filters('the_content', $post->post_content);

  wp_send_json_success([
    'id'        => (int) $post->ID,
    'slug'      => $post->post_name,
    'post_type' => $post->post_type,
    'title'     => get_the_title($post),
    'html'      => $html,
  ]);
}

/**
 * @see http://tgmpluginactivation.com/configuration/ for detailed documentation.
 *
 * @package    TGM-Plugin-Activation
 * @subpackage Example
 * @version    2.6.1 for parent theme Lentes Chile for publication on WordPress.org
 * @author     Thomas Griffin, Gary Jones, Juliette Reinders Folmer
 * @copyright  Copyright (c) 2011, Thomas Griffin
 * @license    http://opensource.org/licenses/gpl-2.0.php GPL v2 or later
 * @link       https://github.com/TGMPA/TGM-Plugin-Activation
 */

require_once get_template_directory() . '/inc/tgm/class-tgm-plugin-activation.php';

/**
 * Slugs (español) de las páginas de categoría → etiqueta del menú. Fuente única
 * usada por el mapa de idioma y por el shortcode lens_cats_nav. Se resuelven por
 * slug (no por ID) para no depender de IDs que pueden no coincidir.
 */
function lc_category_slugs() {
  return array(
    'coverage-65-mm' => '65 MM COVERAGE',
    'full-frame'     => 'FULL FRAME',
    'super-35'       => 'S35',
    'super-16'       => 'S16',
    'cinema-gear'    => 'CINEMA GEAR',
  );
}

/**
 * Mapa ES->EN de rutas (path) para reescribir los links de navegación en páginas
 * inglesas. Se construye con Polylang como fuente de verdad: nada de slugs EN
 * hardcodeados, así que sirve aunque cambien los slugs de las páginas inglesas.
 */
function lc_lang_url_map() {
  if (!function_exists('pll_get_post')) return array();

  // Páginas de categoría + catálogo/contacto, resueltas por slug español.
  $slugs = array_keys(lc_category_slugs());
  $slugs[] = 'catalogo';
  $slugs[] = 'contacto';

  $ids = array();
  foreach ($slugs as $slug) {
    $p = get_page_by_path($slug);
    if ($p) $ids[] = (int) $p->ID;
  }
  $front = (int) get_option('page_on_front');
  if ($front) $ids[] = $front;

  $map = array();
  foreach (array_unique($ids) as $id) {
    $en_id = pll_get_post((int) $id, 'en');
    if (!$en_id || (int) $en_id === (int) $id) continue;

    $es_url = get_permalink((int) $id);
    $en_url = get_permalink((int) $en_id);
    if (!$es_url || !$en_url) continue;

    $es_path = wp_parse_url($es_url, PHP_URL_PATH);
    $en_path = wp_parse_url($en_url, PHP_URL_PATH);
    if (!$es_path || !$en_path) continue;

    $map[trailingslashit($es_path)] = trailingslashit($en_path);
  }

  return $map;
}

add_action('wp_enqueue_scripts', function () {
  $rel  = '/assets/js/lents-tabs.js';
  $path = get_stylesheet_directory() . $rel;
  $url  = get_stylesheet_directory_uri() . $rel;

  wp_enqueue_script(
    'lents-tabs',
    $url,
    array(),
    file_exists($path) ? filemtime($path) : '1.0.0',
    false // HEAD por ahora para descartar wp_footer
  );

  wp_add_inline_script('lents-tabs', 'console.log("[lents-tabs] loaded");', 'before');

  wp_localize_script('lents-tabs', 'LensPanel', array(
    'ajaxUrl' => admin_url('admin-ajax.php'),
    'lang'    => function_exists('pll_current_language') ? pll_current_language('slug') : '',
    'urlMap'  => lc_lang_url_map(),
  ));
}, 20);





add_action('rest_api_init', function () {
  register_rest_route('lens/v1', '/pattern/(?P<id>\d+)', [
    'methods'  => 'GET',
    'callback' => function (\WP_REST_Request $req) {
      $id = (int) $req->get_param('id');

      $post = get_post($id);
      if (!$post || $post->post_type !== 'wp_block') {
        return new \WP_REST_Response(['ok' => false, 'html' => '<p>No encontrado.</p>'], 404);
      }

      // Si no estás logueado, solo publicados
      if (!is_user_logged_in() && $post->post_status !== 'publish') {
        return new \WP_REST_Response(['ok' => false, 'html' => '<p>No público.</p>'], 403);
      }

      // Render completo como frontend (incluye Cover + inner blocks correctamente)
      $html = apply_filters('the_content', $post->post_content);

      return new \WP_REST_Response(['ok' => true, 'html' => $html], 200);
    },
    'permission_callback' => '__return_true',
  ]);
});

add_action('rest_api_init', function () {
  register_rest_route('lens/v1', '/pattern-by-slug/(?P<slug>[a-z0-9-]+)', [
    'methods'  => 'GET',
    'callback' => function (\WP_REST_Request $req) {
      $slug = sanitize_title($req->get_param('slug'));

      $post = get_page_by_path($slug, OBJECT, 'wp_block');
      if (!$post) {
        return new \WP_REST_Response(['ok' => false, 'html' => '<p>No encontrado.</p>'], 404);
      }

      if (!is_user_logged_in() && $post->post_status !== 'publish') {
        return new \WP_REST_Response(['ok' => false, 'html' => '<p>No público.</p>'], 403);
      }

      $html = apply_filters('the_content', $post->post_content);
      return new \WP_REST_Response(['ok' => true, 'id' => (int)$post->ID, 'slug' => $post->post_name, 'html' => $html], 200);
    },
    'permission_callback' => '__return_true',
  ]);
});

add_action('tgmpa_register', 'lentes_chile_register_required_plugins', 0);
function lentes_chile_register_required_plugins()
{
	$plugins = array(
		array(
			'name'      => 'Superb Addons',
			'slug'      => 'superb-blocks',
			'required'  => false,
		)
	);

	$config = array(
		'id'           => 'lentes-chile',
		'default_path' => '',
		'menu'         => 'tgmpa-install-plugins',
		'has_notices'  => true,
		'dismissable'  => true,
		'dismiss_msg'  => '',
		'is_automatic' => true,
		'message'      => '',
	);

	tgmpa($plugins, $config);
}


function lentes_chile_pattern_styles()
{
	wp_enqueue_style('lentes-chile-patterns', get_template_directory_uri() . '/assets/css/patterns.css', array(), filemtime(get_template_directory() . '/assets/css/patterns.css'));
	if (is_admin()) {
		global $pagenow;
		if ('site-editor.php' === $pagenow) {
			// Do not enqueue editor style in site editor
			return;
		}
		wp_enqueue_style('lentes-chile-editor', get_template_directory_uri() . '/assets/css/editor.css', array(), filemtime(get_template_directory() . '/assets/css/editor.css'));
	}
}
add_action('enqueue_block_assets', 'lentes_chile_pattern_styles');

// Fuerza a cargar estilos de bloques (core + plugins) aunque los bloques aparezcan por AJAX/JS
add_filter('should_load_separate_core_block_assets', '__return_false', 99);
add_filter('should_load_separate_block_assets', '__return_false', 99);

// (Extra) Asegura que el CSS base de bloques esté en el frontend
add_action('wp_enqueue_scripts', function () {
  wp_enqueue_style('wp-block-library');
  wp_enqueue_style('wp-block-library-theme');
}, 1);


add_theme_support('wp-block-styles');

// Removes the default wordpress patterns
add_action('init', function () {
	remove_theme_support('core-block-patterns');
});

// Register customer Lentes Chile pattern categories
function lentes_chile_register_block_pattern_categories()
{
	register_block_pattern_category(
		'header',
		array(
			'label'       => __('Header', 'lentes-chile'),
			'description' => __('Header patterns', 'lentes-chile'),
		)
	);
	register_block_pattern_category(
		'call_to_action',
		array(
			'label'       => __('Call To Action', 'lentes-chile'),
			'description' => __('Call to action patterns', 'lentes-chile'),
		)
	);
	register_block_pattern_category(
		'content',
		array(
			'label'       => __('Content', 'lentes-chile'),
			'description' => __('Lentes Chile content patterns', 'lentes-chile'),
		)
	);
	register_block_pattern_category(
		'teams',
		array(
			'label'       => __('Teams', 'lentes-chile'),
			'description' => __('Team patterns', 'lentes-chile'),
		)
	);
	register_block_pattern_category(
		'banners',
		array(
			'label'       => __('Banners', 'lentes-chile'),
			'description' => __('Banner patterns', 'lentes-chile'),
		)
	);
	register_block_pattern_category(
		'contact',
		array(
			'label'       => __('Contact', 'lentes-chile'),
			'description' => __('Contact patterns', 'lentes-chile'),
		)
	);
	register_block_pattern_category(
		'layouts',
		array(
			'label'       => __('Layouts', 'lentes-chile'),
			'description' => __('layout patterns', 'lentes-chile'),
		)
	);
	register_block_pattern_category(
		'testimonials',
		array(
			'label'       => __('Testimonial', 'lentes-chile'),
			'description' => __('Testimonial and review patterns', 'lentes-chile'),
		)
	);

}

add_action('init', 'lentes_chile_register_block_pattern_categories');

// Navegación de categorías (por slug) + activo automático
add_shortcode('lens_cats_nav', function () {

  $cats = lc_category_slugs(); // slug español => etiqueta

  $current_id = get_queried_object_id();
  $lang = function_exists('pll_current_language') ? pll_current_language('slug') : '';

  $out  = '<nav class="lens-cats" aria-label="Categorías">';
  foreach ($cats as $slug => $label) {
    $p = get_page_by_path($slug);
    if (!$p) continue;

    // En inglés (u otro idioma) apunta a la traducción de la página de categoría.
    $target_id = (int) $p->ID;
    if ($lang && function_exists('pll_get_post')) {
      $tr = pll_get_post($target_id, $lang);
      if ($tr) $target_id = (int) $tr;
    }

    $url = get_permalink($target_id);
    if (!$url) continue;

    $is_active = ($current_id == $target_id);
    $classes = 'lens-cat' . ($is_active ? ' is-active' : '');

    $out .= sprintf(
      '<a class="%s" href="%s">%s</a>',
      esc_attr($classes),
      esc_url($url),
      esc_html($label)
    );
  }
  $out .= '</nav>';

  return $out;
});








// Initialize information content
require_once trailingslashit(get_template_directory()) . 'inc/vendor/autoload.php';

use SuperbThemesThemeInformationContent\ThemeEntryPoint;
add_action("init", function () {
ThemeEntryPoint::init([
    'type' => 'block', // block / classic
    'theme_url' => 'https://superbthemes.com/lentes-chile/',
    'demo_url' => 'https://superbthemes.com/demo/lentes-chile/',
    'features' => array(
    	array(
    		'title' => __("Theme Designer", "lentes-chile"),
    		'icon' => "lego-duotone.webp",
    		'description' => __("Choose from over 300 designs for footers, headers, landing pages & all other theme parts.", "lentes-chile")
    	),
    	   	array(
    		'title' => __("Editor Enhancements", "lentes-chile"),
    		'icon' => "1-1.png",
    		'description' => __("Enhanced editor experience, grid systems, improved block control and much more.", "lentes-chile")
    	),
    	array(
    		'title' => __("Custom CSS", "lentes-chile"),
    		'icon' => "2-1.png",
    		'description' => __("Add custom CSS with syntax highlight, custom display settings, and minified output.", "lentes-chile")
    	),
    	array(
    		'title' => __("Animations", "lentes-chile"),
    		'icon' => "wave-triangle-duotone.webp",
    		'description' => __("Animate any element on your website with one click. Choose from over 50+ animations.", "lentes-chile")
    	),
    	array(
    		'title' => __("WooCommerce Integration", "lentes-chile"),
    		'icon' => "shopping-cart-duotone.webp",
    		'description' => __("Choose from over 100 unique WooCommerce designs for your e-commerce store.", "lentes-chile")
    	),
    	array(
    		'title' => __("Responsive Controls", "lentes-chile"),
    		'icon' => "arrows-out-line-horizontal-duotone.webp",
    		'description' => __("Make any theme mobile-friendly with SuperbThemes responsive controls.", "lentes-chile")
    	)
    )
]);
});

// Polylang language switcher shortcode
add_shortcode('lc_lang_switcher', function($atts) {
  if (!function_exists('pll_the_languages')) return '';

  $atts = shortcode_atts([
    'dropdown'         => 0,
    'show_flags'       => 0,
    'show_names'       => 1,
    'display_names_as' => 'slug', // imprime "es"/"en" desde el servidor (evita el flash del nombre completo)
    'echo'             => 0,
  ], $atts);

  // pll_the_languages devuelve HTML si echo=0
  return pll_the_languages($atts);
});

add_action('wp_head', function () { ?>
  <script>
  (function(){
    try{
      var m = localStorage.getItem('lc_color_mode');
      var root = document.documentElement;
      if(m === 'light'){
        root.classList.add('theme-light');
        root.classList.remove('theme-dark');
      } else {
        root.classList.add('theme-dark');
        root.classList.remove('theme-light');
      }
    } catch(e) {}
  })();
  </script>
<?php }, 0);

