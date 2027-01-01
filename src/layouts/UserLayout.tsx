import React, { useState } from "react";
import { Layout, Menu, Button, Space, Dropdown, Avatar, message, Grid, Drawer } from "antd";
import { DesktopOutlined, BookOutlined, UserOutlined, LogoutOutlined, MenuUnfoldOutlined, SunOutlined, MoonOutlined, GlobalOutlined, AppstoreOutlined } from "@ant-design/icons";
import { Outlet, useLocation, useNavigate } from "@umijs/max";
import { api, clearToken, getToken } from "@/services/api";
import { useThemeMode } from "@/theme";
import { useI18n } from "@/i18n";

const { Header, Sider, Content } = Layout;

export default function UserLayout() {
  const { t, locale, setLocale } = useI18n();
  const [branding, setBranding] = React.useState<any>(null);
  const [me, setMe] = React.useState<any>(null);
  React.useEffect(() => {
    fetch("/api/branding").then(r => r.json()).then(j => { if (j && j.code === 0 && j.data) setBranding(j.data); }).catch(() => {});
    fetch("/api/user/current", { headers: { Authorization: `Bearer ${localStorage.getItem("rd-token") || ""}` } })
      .then(r => r.json())
      .then(res => { if (res.code === 0) setMe(res.data); })
      .catch(() => {});
  }, []);
  const { mode, resolved, setMode } = useThemeMode();
  const dark = resolved === "dark";
  const navigate = useNavigate();
  // 登录守卫：未登录一律回登录页
  React.useEffect(() => {
    if (!localStorage.getItem("rd-token")) navigate("/login", { replace: true });
  }, []);
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;

  const menuItems = [
    { key: "/user/devices", icon: <DesktopOutlined />, label: t("user.menu.devices") },
    { key: "/user/address-books", icon: <BookOutlined />, label: t("user.menu.ab") },
    { key: "/user/account", icon: <UserOutlined />, label: t("user.menu.account") },
  ];

  const onLogout = async () => {
    try { await api.logout(); } catch {}
    clearToken();
    message.success("已退出登录");
    navigate("/login");
  };

  return (
    <Layout style={{ minHeight: "100vh", background: dark ? "#141414" : "#f5f7fa" }}>
      <Header style={{ background: dark ? "#1f1f1f" : "#fff", padding: "0 16px", display: "flex", alignItems: "center", height: 56, lineHeight: "56px", position: "sticky", top: 0, zIndex: 100 }}>
        {isMobile && <Button type="text" style={{ color: dark ? "#fff" : "#141414", marginRight: 4 }} icon={<MenuUnfoldOutlined />} onClick={() => setDrawerOpen(true)} />}
        <div style={{ display: "flex", alignItems: "center", gap: 10, color: dark ? "#fff" : "#141414", fontWeight: 700, fontSize: 15 }}>
          <img src={branding?.logo_data || "/console/zephdesk_logo_32.png"} alt={branding?.site_name || "ZephDesk"} style={{ width: 26, height: 26, borderRadius: 6, display: "block" }} />
          <span>{!isMobile && (branding?.site_name || "ZephDesk Console")}</span>
        </div>
        <div style={{ flex: 1 }} />
        <Space size={12}>
          {me?.is_admin && (
            <Button
              type="primary"
              icon={<AppstoreOutlined />}
              onClick={() => navigate("/admin/welcome")}
              style={{ borderRadius: 8, fontWeight: 600, boxShadow: "0 2px 8px rgba(22,119,255,0.35)" }}
            >
              {t("user.console")}
            </Button>
          )}
          <Dropdown
            menu={{
              selectable: true,
              selectedKeys: [locale],
              items: [
                { key: "zh-CN", label: "简体中文" },
                { key: "en-US", label: "English" },
              ],
              onClick: ({ key }) => setLocale(key as any),
            }}
          >
            <Button type="text" style={{ color: dark ? "#fff" : "#141414" }} icon={<GlobalOutlined />} />
          </Dropdown>
          <Button type="text" style={{ color: dark ? "#fff" : "#141414" }} icon={dark ? <SunOutlined /> : <MoonOutlined />} onClick={() => setMode(dark ? "light" : "dark")} />
          <Avatar size={28} icon={<UserOutlined />} />
          <Button type="text" style={{ color: dark ? "#fff" : "#141414" }} icon={<LogoutOutlined />} onClick={onLogout}>{t("user.logout")}</Button>
        </Space>
      </Header>
      <Layout>
        {!isMobile && (
          <Sider width={200} theme={dark ? "dark" : "light"} style={{ background: dark ? "#1f1f1f" : "#fff" }}>
            <Menu mode="inline" theme={dark ? "dark" : "light"} selectedKeys={[location.pathname]} items={menuItems} onClick={({ key }) => navigate(key)} />
          </Sider>
        )}
        <Content style={{ padding: 16 }}>
          <Outlet />
        </Content>
      </Layout>
      <Drawer placement="left" open={drawerOpen} onClose={() => setDrawerOpen(false)} width={220} styles={{ body: { padding: 0 } }}>
        <Menu mode="inline" selectedKeys={[location.pathname]} items={menuItems} onClick={({ key }) => { navigate(key); setDrawerOpen(false); }} />
      </Drawer>
    </Layout>
  );
}
