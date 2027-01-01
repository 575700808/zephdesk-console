import React, { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Table, Tag, Tabs, Button, Input, Modal, message, Popconfirm, Space, Drawer, Descriptions, Tooltip, Typography, Form, Select, Badge } from "antd";
import { api } from "../../services/api";

const { Text } = Typography;

const __S = (k: string) => (a: any, b: any) => String(a?.[k] ?? "").localeCompare(String(b?.[k] ?? ""));
const __N = (k: string) => (a: any, b: any) => Number(a?.[k] ?? 0) - Number(b?.[k] ?? 0);

// ── 语义化映射 ─────────────────────────────────────────────

const ACTION_MAP: Record<string, { label: string; color: string }> = {
  connect: { label: "远程控制", color: "blue" },
  relay: { label: "中继连接", color: "geekblue" },
  close: { label: "已结束", color: "default" },
};

const TYPE_MAP: Record<number, string> = { 0: "远程控制", 1: "文件传输", 2: "终端", 3: "RDP", 4: "端口转发" };

const CONSOLE_ACTION_MAP: Record<string, string> = {
  login: "登录", logout: "退出", user_create: "创建用户", user_update: "编辑用户", user_delete: "删除用户",
  role_update: "编辑角色", group_update: "编辑分组", device_update: "编辑设备", device_delete: "删除设备",
  ab_update: "编辑地址簿", strategy_update: "编辑策略", settings_update: "修改设置",
  branding_update: "修改品牌", alert_ack: "告警处置", password_change: "修改密码",
};
const localizeAction = (v: string) => CONSOLE_ACTION_MAP[v] || v || "-";

const SENSITIVE_ACTIONS = new Set(["user_delete", "role_update", "device_delete", "strategy_update", "settings_update"]);

const fmtTime = (v?: string) => (v ? v.replace("T", " ").slice(0, 19) : "-");

const fmtDuration = (sec: number) => {
  if (!sec || sec <= 0) return "-";
  const m = Math.floor(sec / 60), s = sec % 60;
  return m > 0 ? `${m}分${s.toString().padStart(2, "0")}秒` : `${s}秒`;
};

// 文件事件 info 解析（含 API merge 进来的顶层字段）
// {"files":[["名",大小]],"ip":"x","name":"Admin","num":1,"peer_id":"被控","id":"主控","type":0,"path":"...","uuid":"..."}
const parseFileInfo = (info?: string) => {
  if (!info) return null;
  try {
    const j = JSON.parse(info);
    const files = (j.files || []) as [string, number][];
    return {
      names: files.map((f) => f[0] || "").filter(Boolean),
      fileSizes: files.map((f) => f[1] || 0),
      totalSize: files.reduce((s: number, f) => s + (f[1] || 0), 0),
      num: (j.num ?? files.length) as number,
      ip: (j.ip || "") as string,
      name: (j.name || "") as string,
      peer_id: (j.peer_id || "") as string,
      my_id: (j.id || "") as string,
      typ: (j.type ?? -1) as number,
      path: (j.path || "") as string,
      uuid: (j.uuid || "") as string,
      conn_id: (j.conn_id ?? 0) as number,
    };
  } catch { return null; }
};

const fmtSize = (b: number) => {
  if (!b || b <= 0) return "-";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0, v = b;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${u[i]}`;
};

// 设备显示：别名优先，ID 收 tooltip
const PeerCell = ({ id, alias, hostname, owner }: { id?: string; alias?: string; hostname?: string; owner?: string }) => {
  const name = alias || hostname || id || "-";
  return (
    <Tooltip title={<>ID: {id || "-"}{owner ? <br /> : null}{owner ? `归属: ${owner}` : null}</>}>
      <span>{name}</span>
    </Tooltip>
  );
};

// 主控 → 被控 箭头式
const FlowCell = ({ r }: { r: any }) => (
  <Space size={4}>
    <PeerCell id={r.from_peer} alias={r.from_alias} hostname={r.from_hostname} owner={r.from_owner} />
    <Text type="secondary">→</Text>
    <PeerCell id={r.peer_id} alias={r.peer_alias} hostname={r.peer_hostname} owner={r.peer_owner} />
  </Space>
);

const SessionCell = ({ sid }: { sid?: string }) =>
  sid ? <Tooltip title={sid}><span>{sid.length > 10 ? `…${sid.slice(-8)}` : sid}</span></Tooltip> : "-";

const RiskCell = ({ level, reason }: { level?: number; reason?: string }) =>
  level ? (
    <Tooltip title={reason || "命中风险规则"}>
      <Tag color={level >= 2 ? "red" : "orange"}>{level >= 2 ? "高危" : "可疑"}</Tag>
    </Tooltip>
  ) : <Tag color="green">正常</Tag>;

export default function LogsPage() {
  const location = useLocation();
  const TAB_KEYS = ["conn", "file", "alarm", "console", "login"];
  const tabFromPath = () => {
    const seg = (location.pathname.split("/").filter(Boolean).pop() || "").toLowerCase();
    return TAB_KEYS.includes(seg) ? seg : "conn";
  };
  const [tab, setTab] = useState<string>(tabFromPath());
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [riskFilter, setRiskFilter] = useState<string>("");
  const [kw, setKw] = useState("");
  const [detail, setDetail] = useState<any>(null);
  const [ackTarget, setAckTarget] = useState<any>(null);
  const [ackNote, setAckNote] = useState("");
  const [ackHistory, setAckHistory] = useState<any[]>([]);
  const [ackForm] = Form.useForm();

  const load = useCallback(async (which = tab) => {
    setLoading(true);
    try {
      let res: any;
      if (which === "conn") res = await api.auditConn({ page: 1, page_size: 500, risk_level: riskFilter === "" ? undefined : riskFilter });
      else if (which === "file") res = await api.auditFile({ page: 1, page_size: 500 });
      else if (which === "alarm") res = await api.auditConn({ page: 1, page_size: 500, risk_level: 1 });
      else if (which === "console") res = await api.consoleActivity({ page: 1, page_size: 500 });
      else res = await api.loginLogs({ page: 1, page_size: 500, exclude_client: "web-console" });
      const rows = (res.list || []).filter((x: any) =>
        !kw || JSON.stringify(x).toLowerCase().includes(kw.toLowerCase())
      );
      setList(rows);
      setTotal(rows.length);
    } catch (e: any) { message.error(e.message); }
    finally { setLoading(false); }
  }, [tab, riskFilter, kw]);

  useEffect(() => { setTab(tabFromPath()); }, [location.pathname]);
  useEffect(() => { load(tab); }, [tab, load]);

  const openAck = async (r: any) => {
    setAckTarget(r); setAckNote("");
    try {
      const res = await api.auditAlertActions(r.id);
      setAckHistory(res.list || []);
    } catch { setAckHistory([]); }
  };

  const doAck = async () => {
    if (!ackTarget) return;
    try {
      await api.auditAlertAck(ackTarget.id, "ack", ackNote);
      message.success("已标记处置");
      setAckTarget(null); load(tab);
    } catch (e: any) { message.error(e.message); }
  };

  const onCloseConn = async (id: number) => {
    try { await api.auditConnClose(id); message.success("已标记关闭"); load(tab); }
    catch (e: any) { message.error(e.message); }
  };

  // ── 连接/告警共用列 ──
  const connColumns: any[] = [
    { title: "ID", dataIndex: "id", sorter: __N("id"), width: 64 },
    { title: "动作", dataIndex: "action", width: 92, render: (v: string) => {
      const m = ACTION_MAP[v] || { label: v || "-", color: "default" };
      return <Tag color={m.color}>{m.label}</Tag>;
    } },
    { title: "主控 → 被控", width: 260, render: (_: any, r: any) => <FlowCell r={r} /> },
    { title: "主控用户", dataIndex: "from_name", width: 100, render: (v: string, r: any) => v || r.from_owner || "-" },
    { title: "类型", dataIndex: "type", width: 88, render: (v: number) => TYPE_MAP[v] || (v === 0 ? "远程控制" : String(v)) },
    { title: "来源 IP", dataIndex: "ip", sorter: __S("ip"), width: 120 },
    { title: "会话", dataIndex: "session_id", width: 110, render: (v: string) => <SessionCell sid={v} /> },
    { title: "时长", dataIndex: "duration", width: 90, render: (v: number, r: any) =>
      r.close_time > 0 ? fmtDuration(v) : <Badge status="processing" text="进行中" /> },
    { title: "风险", dataIndex: "risk_level", width: 80, render: (v: number, r: any) => <RiskCell level={v} reason={r.risk_reason} /> },
    { title: "时间", dataIndex: "created_at", sorter: __S("created_at"), width: 150, render: fmtTime },
    { title: "操作", width: 150, render: (_: any, r: any) => (
      <Space size={4}>
        <Button size="small" onClick={() => setDetail(r)}>详情</Button>
        {tab === "alarm" && <Button size="small" type="primary" ghost onClick={() => openAck(r)}>处置</Button>}
        {tab === "conn" && r.close_time === 0 && (
          <Popconfirm title="标记该连接已关闭？" onConfirm={() => onCloseConn(r.id)}>
            <Button size="small" danger>关闭</Button>
          </Popconfirm>
        )}
      </Space>
    ) },
  ];

  const fileColumns: any[] = [
    { title: "ID", dataIndex: "id", sorter: __N("id"), width: 64 },
    {
      // 被控设备（文件传输的对端）
      title: "设备", width: 120,
      render: (_: any, r: any) => {
        const fi = parseFileInfo(r.info);
        return fi?.peer_id || "-";
      },
    },
    {
      // 主控设备（发起文件会话的客户端）
      title: "来源设备", width: 120,
      render: (_: any, r: any) => {
        const fi = parseFileInfo(r.info);
        return r.from_peer || fi?.my_id || "-";
      },
    },
    {
      title: "来源名称", width: 140, ellipsis: true,
      render: (_: any, r: any) => {
        const fi = parseFileInfo(r.info);
        return r.from_owner || fi?.name || "-";
      },
    },
    {
      title: "IP", width: 120,
      render: (_: any, r: any) => {
        const fi = parseFileInfo(r.info);
        return fi?.ip || "-";
      },
    },
    {
      // 方向：type 0=RemoteSend（主控→被控）1=RemoteReceive（被控→主控）
      title: "类型", width: 150,
      render: (_: any, r: any) => {
        const fi = parseFileInfo(r.info);
        if (!fi || fi.typ < 0) return r.is_file ? "文件" : "文件夹";
        return fi.typ === 0
          ? <Tag color="blue">到远程: {fi.peer_id || "-"}</Tag>
          : <Tag color="cyan">从远程: {fi.peer_id || "-"}</Tag>;
      },
    },
    {
      title: "数量", width: 70,
      render: (_: any, r: any) => {
        const fi = parseFileInfo(r.info);
        return fi?.num ?? "-";
      },
    },
    {
      // 文件信息：多文件时名+大小逐行
      title: "文件信息", ellipsis: true,
      render: (_: any, r: any) => {
        const fi = parseFileInfo(r.info);
        if (!fi) return r.info || "-";
        if (fi.names.length) {
          return (
            <div>
              {fi.names.map((n, i) => (
                <div key={i} style={{ display: "flex", gap: 8 }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }} title={n}>{n}</span>
                  <span style={{ color: "#999", flexShrink: 0 }}>{fmtSize(fi.fileSizes[i] || 0)}</span>
                </div>
              ))}
              {fi.num > fi.names.length && <span style={{ color: "#999" }}>…共 {fi.num} 个</span>}
            </div>
          );
        }
        return `${fi.num} 个文件 · ${fmtSize(fi.totalSize)}`;
      },
    },
    {
      title: "路径", width: 200, ellipsis: true,
      render: (_: any, r: any) => {
        const fi = parseFileInfo(r.info);
        return fi?.path ? <Tooltip title={fi.path}><span>{fi.path}</span></Tooltip> : "-";
      },
    },
    {
      title: "uuid", width: 120,
      render: (_: any, r: any) => {
        const fi = parseFileInfo(r.info);
        if (!fi?.uuid) return "-";
        const short = fi.uuid.length > 12 ? `${fi.uuid.slice(0, 8)}…` : fi.uuid;
        return <Tooltip title={fi.uuid}><span style={{ fontFamily: "monospace", fontSize: 12 }}>{short}</span></Tooltip>;
      },
    },
    { title: "创建时间", dataIndex: "created_at", sorter: __S("created_at"), width: 150, render: fmtTime },
    { title: "操作", width: 70, render: (_: any, r: any) => <Button size="small" onClick={() => setDetail(r)}>详情</Button> },
  ];

  const consoleColumns: any[] = [
    { title: "ID", dataIndex: "id", width: 64 },
    { title: "用户", dataIndex: "username", width: 100, render: (v: string, r: any) => v || (r.log_type === "fail" ? (r.uuid || "-") : `#${r.user_id}`) },
    { title: "动作", dataIndex: "action", width: 130, render: (v: string) => {
      const label = localizeAction(v);
      return SENSITIVE_ACTIONS.has(v) ? <Tag color="red">{label}</Tag> : label;
    } },
    { title: "详情", dataIndex: "detail", ellipsis: true },
    { title: "IP", dataIndex: "ip", width: 120 },
    { title: "时间", dataIndex: "created_at", width: 150, render: fmtTime },
    { title: "操作", width: 80, render: (_: any, r: any) => <Button size="small" onClick={() => setDetail(r)}>详情</Button> },
  ];

  const logColumns: any[] = [
    { title: "ID", dataIndex: "id", sorter: __N("id"), width: 64 },
    { title: "用户", dataIndex: "username", width: 100, render: (v: string, r: any) => v || (r.log_type === "fail" ? (r.uuid || "-") : `#${r.user_id}`) },
    { title: "来源", dataIndex: "client", width: 100, render: (v: string) => {
      const m: Record<string, [string, string]> = {
        "web-console": ["网页控制台", "blue"], webadmin: ["网页管理", "geekblue"],
        webclient: ["网页连接", "cyan"], app: ["客户端", "green"],
      };
      const [label, color] = m[v] || [v || "-", "default"];
      return <Tag color={color}>{label}</Tag>;
    } },
    { title: "设备 ID", dataIndex: "device_id", width: 110, render: (v: string) => v || <span style={{ color: "#999" }}>-</span> },
    { title: "IP", dataIndex: "ip", sorter: __S("ip"), width: 125 },
    { title: "结果", dataIndex: "log_type", width: 100, render: (v: string) =>
      v === "fail" ? <Tag color="red">登录失败</Tag> : v === "account" ? "账号登录" : v === "oauth" ? "OAuth" : v || "-" },
    { title: "平台", dataIndex: "platform", width: 95, render: (v: string) =>
      ({ windows: "Windows", macos: "macOS", linux: "Linux", android: "Android", ios: "iPhone/iPad", web: "Web 浏览器", unknown: "未知" } as any)[v] || v || "-" },
    { title: "时间", dataIndex: "created_at", sorter: __S("created_at"), width: 150, render: fmtTime },
    { title: "操作", width: 80, render: (_: any, r: any) => <Button size="small" onClick={() => setDetail(r)}>详情</Button> },
  ];

  const columns = tab === "conn" || tab === "alarm" ? connColumns : tab === "file" ? fileColumns : tab === "console" ? consoleColumns : logColumns;

  const detailItems = detail ? Object.entries(detail)
    .filter(([k]) => !["id"].includes(k))
    .map(([k, v]) => ({ key: k, label: k, children: typeof v === "object" ? JSON.stringify(v) : String(v ?? "-") })) : [];

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <Input.Search
          placeholder="关键词过滤（用户/设备/IP/会话…）"
          allowClear style={{ width: 280 }}
          onSearch={setKw} value={kw}
          onChange={(e) => !e.target.value && setKw("")}
        />
        {tab === "conn" && (
          <Select value={riskFilter} style={{ width: 120 }} onChange={(v) => setRiskFilter(v)}
            options={[{ value: "", label: "全部风险" }, { value: "0", label: "正常" }, { value: "1", label: "可疑" }, { value: "2", label: "高危" }]} />
        )}
        <Text type="secondary">共 {total} 条</Text>
      </Space>

      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          { key: "conn", label: "连接" },
          { key: "file", label: "文件" },
          { key: "alarm", label: "告警" },
          { key: "console", label: "控制台" },
          { key: "login", label: "登录" },
        ]}
      />

      <Table
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={list}
        columns={columns}
        pagination={{ pageSize: 50, showSizeChanger: false, showTotal: (t) => `共 ${t} 条` }}
        scroll={{ x: 1100 }}
      />

      <Drawer title={`记录 #${detail?.id ?? ""}`} open={!!detail} onClose={() => setDetail(null)} width={480}>
        <Descriptions column={1} size="small" bordered items={detailItems} />
      </Drawer>

      <Modal
        title={`处置告警 #${ackTarget?.id ?? ""}`}
        open={!!ackTarget}
        onCancel={() => setAckTarget(null)}
        onOk={doAck}
        okText="确认处置"
      >
        {ackTarget && (
          <Descriptions column={1} size="small" style={{ marginBottom: 12 }}>
            <Descriptions.Item label="主控 → 被控"><FlowCell r={ackTarget} /></Descriptions.Item>
            <Descriptions.Item label="风险原因">{ackTarget.risk_reason || "-"}</Descriptions.Item>
          </Descriptions>
        )}
        <Form form={ackForm} layout="vertical">
          <Form.Item label="处置备注">
            <Input.TextArea value={ackNote} onChange={(e) => setAckNote(e.target.value)} placeholder="例：确认为本人操作，已通知设备负责人" rows={2} />
          </Form.Item>
        </Form>
        {ackHistory.length > 0 && (
          <>
            <Text type="secondary" strong>处置历史</Text>
            {ackHistory.map((h: any) => (
              <div key={h.id} style={{ marginTop: 6, fontSize: 12 }}>
                <Tag color="blue">{localizeAction(h.action)}</Tag>
                {h.note || "-"} — {h.operator_name} @ {fmtTime(h.created_at)}
              </div>
            ))}
          </>
        )}
      </Modal>
    </div>
  );
}
