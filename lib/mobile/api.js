export const APP_NAME = "EntryX";
export const API_BASE_URL = "http://192.168.28.186:3000/api";

export async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    throw new Error(`EntryX API error: ${response.status}`);
  }

  return response.json();
}
