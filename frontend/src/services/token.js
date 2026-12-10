// The login token, kept per browser tab.
//
// sessionStorage is private to a tab, so signing in as someone else in one
// tab (say the HOD) no longer changes who another tab (a coordinator) acts
// as. localStorage keeps the latest login so a newly opened tab or a reload
// is still signed in; a tab adopts it once and then keeps its own copy.
const KEY = "token";

const read = (store) => {
  try {
    return store.getItem(KEY);
  } catch {
    return null;
  }
};

export const getToken = () => {
  const own = read(sessionStorage);
  if (own) return own;
  const latest = read(localStorage);
  if (latest) {
    try {
      sessionStorage.setItem(KEY, latest);
    } catch {
      /* storage unavailable: use it for this request only */
    }
  }
  return latest;
};

export const setToken = (token) => {
  try {
    sessionStorage.setItem(KEY, token);
    localStorage.setItem(KEY, token);
  } catch {
    /* storage unavailable */
  }
};

/** Signs this tab out; new tabs stop reusing the token only if it was the latest. */
export const clearToken = () => {
  try {
    const own = read(sessionStorage);
    sessionStorage.removeItem(KEY);
    if (!own || read(localStorage) === own) localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
};
