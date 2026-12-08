const productionApiOrigin = 'https://chessquest-30a1.onrender.com';

export function getApiUrl(path) {
  return import.meta.env.PROD
    ? `${productionApiOrigin}${path}`
    : path;
}
