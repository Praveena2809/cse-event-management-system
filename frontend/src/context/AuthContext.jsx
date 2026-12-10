import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../services/api";
import { clearToken, getToken, setToken } from "../services/token";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = () => {
    const token = getToken();
    const request = token ? api.get("/auth/me") : Promise.reject(new Error("no token"));
    return request
      .then(({ data }) => setUser(data.user))
      .catch(() => {
        if (token) clearToken();
        setUser(null);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMe();
     
  }, []);

  // const login = async (email, password) => {
  //   const { data } = await api.post("/auth/login", { email, password });
  //   localStorage.setItem("token", data.token);
  //   setUser(data.user);
  //   return data.user;
  // };
  // const login = async (email, password, expectedRole) => {
  //   const { data } = await api.post("/auth/login", {
  //     email,
  //     password,
  //     role: expectedRole,
  //   });
  
  //   localStorage.setItem("token", data.token);
  //   setUser(data.user);
  //   return data.user;
  // };
  // const login = async (email, password, expectedRole) => {
  //   const { data } = await api.post("/auth/login", {
  //     email,
  //     password,
  //   });
  
  //   // BLOCK WRONG ROLE BEFORE LOGIN STATE
  //   if (expectedRole && data.user.role !== expectedRole) {
  //     throw new Error(
  //       `Only ${expectedRole} can login here`
  //     );
  //   }
  
  //   localStorage.setItem("token", data.token);
  //   setUser(data.user);
  
  //   return data.user;
  // };
  const login = async (email, password, expectedRole) => {
    const { data } = await api.post("/auth/login", {
      email,
      password,
    });
  
    // STOP wrong-role login immediately
    if (expectedRole === "student") {
      if (
        data.user.role !== "participant" &&
        data.user.role !== "coordinator" &&
        data.user.role !== "head_coordinator"
      ) {
        return Promise.reject({
          response: {
            data: {
              message:
                "Only students can login here",
            },
          },
        });
      }
    }
    else if (
      expectedRole &&
      data.user.role !== expectedRole &&
      // head coordinators are coordinators too
      !(expectedRole === "coordinator" && data.user.role === "head_coordinator")
    ) {
      return Promise.reject({
        response: {
          data: {
            message: `Only ${expectedRole} can login here`,
          },
        },
      });
    }
  
    // only save login if role matches
    setToken(data.token);
  
    setUser(data.user);
  
    return data.user;
  };
  // const register = async (payload) => {
  //   const { data } = await api.post("/auth/register", payload);
  //   localStorage.setItem("token", data.token);
  //   setUser(data.user);
  //   return data.user;
  // };
  // sign-up emails a code; the session starts once it is verified
  const signup = async (payload) => {
    const { data } = await api.post("/auth/register", payload);
    if (data.token) {
      setToken(data.token);
      setUser(data.user);
    }
    return data;
  };

  /** Starts a session from a server response (e.g. after the email code). */
  const acceptSession = (token, sessionUser) => {
    setToken(token);
    setUser(sessionUser);
  };

  const logout = () => {
    clearToken();
    setUser(null);
  };

  // const value = useMemo(
  //   () => ({ user, loading, login, register, logout, reload: loadMe }),
  //   [user, loading]
  // );
  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      signup,
      acceptSession,
      logout,
      reload: loadMe,
    }),
    [user, loading]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// the hook lives next to its provider on purpose
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

