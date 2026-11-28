export const environment = {
  production: true,
  // Production build: same-origin reverse proxy to the deployed Django backend.
  // If the API is served from a different origin, set the full URL here
  // (e.g. 'https://order-console-api.example.com/api') and rebuild.
  apiBase: '/api',
};