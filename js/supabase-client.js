/* Configuración pública. No colocar contraseñas ni claves secretas aquí. */
'use strict';
window.EVA_CONFIG = Object.freeze({
  url: 'https://tvfbsuzqnnnsbclnakmn.supabase.co',
  publishableKey: 'sb_publishable_tsJ7IERGlg1nJtibDmbgRQ_mhM07sbD',
  adminEmail: 'juliedbejarano22@gmail.com',
  adminUid: '32096b43-2258-4f99-80aa-718751df73d3',
  bucket: 'catalog-images'
});
try {
  if (!window.supabase?.createClient) throw new Error('No cargó la biblioteca de Supabase. Revisa tu conexión a Internet.');
  window.evaDb = window.supabase.createClient(EVA_CONFIG.url, EVA_CONFIG.publishableKey, {
    auth: {
      persistSession: true,
      storage: window.sessionStorage,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'eva-admin-session'
    }
  });
} catch (error) {
  window.evaConnectionError = error.message;
}
