export const getMediaUrl = (path?: string | null) => {
  if (!path) return "";
  if (/^(blob:|data:|https?:\/\/)/i.test(path)) return path;

  const apiBase = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";
  const apiOrigin = apiBase.replace(/\/api\/?.*$/, "");
  const cleanPath = path.replace(/^\/+/, "").replace(/^storage\//, "");

  return `${apiOrigin}/storage/${cleanPath}`;
};
