export function formatCurrency(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(num);
}

export function formatDateTime(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function extractErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  return (
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

export function resolveMediaUrl(pathOrUrl) {
  if (!pathOrUrl) return null;
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }
  const baseUrl = import.meta.env.VITE_API_BASE_URL || "/api";
  // If VITE_API_BASE_URL is e.g. http://localhost:5000/api and pathOrUrl is /api/media/...
  if (baseUrl.startsWith("http") && pathOrUrl.startsWith("/api/")) {
    const origin = baseUrl.replace(/\/api\/?$/, "");
    return `${origin}${pathOrUrl}`;
  }
  return pathOrUrl;
}
