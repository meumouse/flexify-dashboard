/**
 * The names of the plugin's own icon set (`assets/icons/<name>.svg`), which is what a menu item's
 * `settings.icon` stores and what `AssetIcon` draws.
 *
 * Listed here because the browser cannot list a folder and the build should not bundle three hundred
 * SVGs to offer them. `menus.test.ts` checks the list against the folder both ways, so an icon added
 * or removed there fails the tests until it is added or removed here. The artwork in the same folder
 * (logos, the login grid) is left out on purpose: `ARTWORK`.
 */
export const ASSET_ICON_NAMES: readonly string[] = [
	'account_circle', 'add', 'add_column_left', 'add_column_right', 'add_location', 'add_row_above',
	'add_row_below', 'admin_users', 'align-arrow-up', 'analytics', 'api', 'archive', 'arrow_back',
	'arrow_down', 'arrow_downward', 'arrow_drop_down_circle', 'arrow_forward', 'arrow_left_alt',
	'arrow_right', 'arrow_up', 'arrow_upward', 'article', 'at', 'attach_file', 'attach_money',
	'attachment', 'audio_file', 'badge', 'bar_chart', 'bell_new', 'block',
	'bmp-file-format-symbol-svgrepo-com', 'bolt', 'bolt_fill', 'bookmarks', 'border_color', 'build',
	'calendar_today', 'camera', 'cancel', 'category', 'category_search', 'chat', 'check', 'check_box',
	'check_box_outline_blank', 'check_circle', 'chevron_left', 'chevron_right', 'close', 'close-pane',
	'cloud_done', 'cloud_off', 'cloud_sync', 'cloud_upload', 'code', 'command', 'comment', 'compare',
	'computer', 'content_copy', 'copy', 'credit-card', 'crop', 'crop_square', 'crown', 'css',
	'dark_mode', 'dashboard', 'data_object', 'data_usage', 'database', 'delete', 'delete_forever',
	'description', 'desktop', 'devices', 'diamond_shine', 'dock_to_left', 'dock_to_right', 'download',
	'drag_indicator', 'duplicate', 'edit', 'edit_note', 'email', 'equalizer', 'error', 'expand_less',
	'expand_more', 'extension', 'file-plus', 'file_export', 'file_import', 'file_present', 'filter',
	'filter_alt', 'first_page', 'flexify-dashboard', 'flexify-dashboard-dark', 'flip',
	'flip_camera_android', 'folder', 'folder-open-2', 'folder_open', 'folder_zip', 'font_download',
	'format_align_center', 'format_align_justify', 'format_align_left', 'format_align_right',
	'format_bold', 'format_color_fill', 'format_color_text', 'format_h1', 'format_h2', 'format_h3',
	'format_h4', 'format_h5', 'format_italic', 'format_list_bulleted', 'format_list_numbered',
	'format_quote', 'format_strikethrough', 'forum', 'fullscreen', 'fullscreen_exit',
	'gif-svgrepo-com', 'gif_box', 'gift', 'github', 'google', 'grid', 'grid_view', 'group', 'height',
	'help', 'help_alt', 'highlight_mouse_cursor', 'history', 'home', 'horizontal_rule',
	'hourglass_empty', 'html', 'image', 'info', 'information', 'inventory', 'javascript',
	'jpeg-svgrepo-com', 'keep', 'key', 'keyboard_arrow_up', 'label', 'laps', 'last_page', 'layers',
	'left_panel_close', 'lemon', 'library_add', 'light_mode', 'lightbulb', 'link', 'link_off', 'list',
	'list_alt', 'live_help', 'local_shipping', 'location_on', 'lock', 'login', 'logout',
	'low_density', 'memory', 'menu', 'mobile', 'moon', 'more_horiz', 'more_vert', 'north_east',
	'notes', 'notifications', 'notifications-2', 'open-pane', 'open_in_full', 'open_in_new',
	'open_new', 'pages', 'palette', 'password', 'payments', 'pdf-svgrepo-com', 'people', 'person',
	'person_off', 'photo_library', 'photos', 'picture_as_pdf', 'play_arrow', 'play_circle', 'plug-in',
	'png-file-type-svgrepo-com', 'power', 'preview', 'print', 'progress_activity', 'public',
	'publish', 'puzzle', 'radio_button_checked', 'radio_button_unchecked', 'receipt_long', 'redeem',
	'redo', 'refresh', 'refresh-2', 'remove', 'remove_column_right', 'remove_row_below', 'reorder',
	'repeat', 'report', 'resize', 'return', 'right_panel_close', 'rotate_left', 'rotate_right',
	'save', 'schedule', 'search', 'search_off', 'security', 'sell', 'settings', 'shield',
	'shopping_bag', 'sidebar', 'sites', 'slideshow', 'sort', 'sort_by_alpha', 'space_bar', 'sparkles',
	'speed', 'stacks', 'star', 'star_empty', 'star_full', 'star_half', 'storage', 'storefront',
	'swap_horiz', 'table', 'table_chart', 'table_view', 'tablet', 'tag', 'terminal', 'text_fields',
	'text_snippet', 'tick', 'tif-svgrepo-com', 'title', 'toggle_on', 'topography', 'trash', 'tune',
	'undo', 'unfold', 'update', 'upgrade', 'upload', 'upload_24dp',
	'upload_24dp_E3E3E3_FILL0_wght400_GRAD0_opsz24', 'upload_file', 'user', 'users', 'vendbase',
	'verified', 'vertical_align_center', 'video_file', 'videocam', 'view_column', 'view_kanban',
	'view_list', 'visibility', 'visibility_off', 'warning', 'widgets', 'width', 'woobase',
];

/** Files of `assets/icons` that are artwork, not icons to pick. */
export const ARTWORK = ['flexify-dashboard-icon', 'flexify-dashboard-icon-dark','flexify-dashboard-logo', 'flexify-dashboard-logo-text', 'grid-login', 'logo', 'logo-meumouse', 'pb-logo-fill', 'pb-logo-lines'];
