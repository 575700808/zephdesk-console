import React, { useEffect, useState, useCallback } from "react";
import { useI18n } from "@/i18n";
import { Card, Table, Tag, Button, Space, Typography, message } from "antd";
import { DesktopOutlined, ReloadOutlined, LinkOutlined } from "@ant-design/icons";
import { api } from "@/services/api";

const __S = (k: string) => (a: any, b: any) => String(a[k] ?? "").localeCompare(String(b[k] ?? ""));
const __N = (k: string) => (a: any, b: any) => (Number(a[k] || 0)) - (Number(b[k] || 0));
const __B = (k: string) => (a: any, b: any) => (a[k] ? 1 : 0) - (b[k] ? 1 : 0);
const { Title } = Typography;

export default function UserDevices() {
  const { t } = useI18n();
  const [data, setData] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await fetch("/api/user/devices?page=1&page_size=500", {
        headers: { Authorization: `Bearer ${localStorage.getItem("rd-token") || ""}` },
      }).then(r => r.json());
      if (res.code === 0) {
        setData(res.data.list || []);
        setTotal(res.data.total || 0);
      } else {
        message.error(res.message || "加载失败");
      }
    } catch (e: any) {
      message.error(e.message || "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, []);

  const openWebClient = (peer: any) => {
    window.open(`/console/web/?id=${encodeURIComponent(peer.id)}`, "_blank");
  };

  const columns = [
    { title: "ID", dataIndex: "id", sorter: __N("id"), width: 130 },
    { title: t("user.devices.hostname"), dataIndex: "hostname", sorter: __S("hostname") },
    { title: t("user.devices.alias"), dataIndex: "alias", sorter: __S("alias"), render: (v: string) => v || "-" },
    { title: t("user.devices.os"), dataIndex: "os", sorter: __S("os"), render: (v: string) => v || "-" },
    {
      title: t("user.devices.online"),
      key: "online",
      render: (_: any, r: any) => (r.last_online_time && Date.now() / 1000 - r.last_online_time < 300
        ? <Tag color="green">{t("user.devices.online")}</Tag> : <Tag>{t("user.devices.offline")}</Tag>),
    },
    {
      title: t("user.devices.action"),
      key: "action",
      render: (_: any, r: any) => (
        <Button type="primary" size="small" icon={<LinkOutlined />} onClick={() => openWebClient(r)}>{t("user.devices.webconn")}</Button>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <Title level={4} style={{ margin: 0 }}><DesktopOutlined /> {t("user.devices.title")}（{total}）</Title>
        <Button icon={<ReloadOutlined />} onClick={load}>{t("user.devices.refresh")}</Button>
      </div>
      <Card bodyStyle={{ padding: 0 }}>
        <Table rowKey="id" columns={columns as any} dataSource={data} loading={loading} pagination={false} size="middle" />
      </Card>
      <div style={{ marginTop: 12, color: "#888", fontSize: 12 }}>
        提示：点「通过 Web 连接」会在浏览器里打开 ZephDesk Web 客户端（/console/web/），可直接远程访问这台设备。
      </div>
    </div>
  );
}
