import React from "react";
import { ThemeProvider } from "./theme";
import { I18nProvider } from "./i18n";
import { getToken } from "./services/api";
import { loadBranding } from "./services/branding";
import { history } from "@umijs/max";

export async function getInitialState() {
  loadBranding();
  return { token: getToken() };
}

export function rootContainer(container: React.ReactNode) {
  return (
    <ThemeProvider>
      <I18nProvider>{container}</I18nProvider>
    </ThemeProvider>
  );
}

// 路由守卫：没有 token 且不是登录页 → 跳登录
export function onRouteChange({ location }: { location: { pathname: string; query?: Record<string, string> } }) {
  const token = getToken();
  const p = location.pathname.replace(/^\/console\/admin(?=\/|$)/, "").replace(/^\/admin(?=\/|$)/, "") || "/";
  // OIDC 回调：带 oidc_token 的登录页交给 Login 页处理（守卫不得剥 query）
  // 注意 pathname 是 /console/login（umi base）；onRouteChange 的 location.query 不可靠，读真实 search
  const isOidcCallback = /\/login\/?$/.test(location.pathname)
    && new URLSearchParams(window.location.search).get("oidc_token") !== null;
  if (!token && p !== "/login" && !isOidcCallback) {
    history.replace({ pathname: "/login" });
  }
  if (token && p === "/login" && !isOidcCallback) {
    history.replace({ pathname: "/user/devices" });
  }
}
