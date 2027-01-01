import React, { useEffect, useState } from "react";
import { Card, Form, Input, Button, Typography, message, Descriptions, Tag, Space, Divider, Alert } from "antd";
import { UserOutlined, LockOutlined, SafetyOutlined } from "@ant-design/icons";

const { Title } = Typography;

export default function UserAccount() {
  const [info, setInfo] = useState<any>(null);
  const [perms, setPerms] = useState<any>(null);
  const [pwdForm] = Form.useForm();
  const [profileForm] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [twofa, setTwofa] = useState<any>(null);

  const auth = () => ({ Authorization: `Bearer ${localStorage.getItem("rd-token") || ""}` });

  useEffect(() => {
    fetch("/api/user/current", { headers: auth() }).then(r => r.json()).then(res => {
      if (res.code === 0) {
        setInfo(res.data);
        profileForm.setFieldsValue({ nickname: res.data.nickname || "", email: res.data.email || "" });
      }
    }).catch(() => {});
    fetch("/api/user/permissions", { headers: auth() }).then(r => r.json()).then(res => {
      if (res.code === 0) setPerms(res.data);
    }).catch(() => {});
    fetch("/api/admin/2fa/status", { headers: auth() }).then(r => r.json()).then(res => {
      if (res.code === 0) setTwofa(res.data);
    }).catch(() => {});
  }, []);

  const isSso = info?.is_sso === true;

  const onProfile = async (v: any) => {
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ nickname: v.nickname || "", email: v.email || "" }),
      }).then(r => r.json());
      if (res.code === 0) {
        message.success("资料已更新");
        setInfo({ ...info, nickname: v.nickname, email: v.email });
      } else message.error(res.message || "更新失败");
    } catch (e: any) { message.error(e.message || "更新失败"); }
    finally { setSaving(false); }
  };

  const onChangePwd = async (v: any) => {
    setSaving(true);
    try {
      const res = await fetch("/api/user/change_cur_pwd", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ old_password: v.old_password, new_password: v.new_password }),
      }).then(r => r.json());
      if (res.code === 0) {
        message.success("密码修改成功");
        pwdForm.resetFields();
      } else message.error(res.message || "修改失败");
    } catch (e: any) { message.error(e.message || "修改失败"); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <Title level={4}><UserOutlined /> 个人中心</Title>

      <Card title="我的资料" style={{ marginBottom: 16 }}>
        {info ? (
          <>
            <Descriptions column={2} size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label="用户名">{info.username}</Descriptions.Item>
              <Descriptions.Item label="角色">{info.role_id ? `角色 #${info.role_id}` : "默认"}</Descriptions.Item>
              <Descriptions.Item label="分组">{info.group_id ? `分组 #${info.group_id}` : "-"}</Descriptions.Item>
              <Descriptions.Item label="登录方式">
                {isSso ? <Tag color="purple">OIDC 单点登录</Tag> : <Tag color="green">本地账号</Tag>}
              </Descriptions.Item>
            </Descriptions>
            <Form form={profileForm} layout="vertical" onFinish={onProfile} style={{ maxWidth: 420 }}>
              <Form.Item label="昵称" name="nickname" rules={[{ max: 64, message: "最长 64 字符" }]}>
                <Input placeholder="显示昵称" />
              </Form.Item>
              <Form.Item label="邮箱" name="email" rules={[{ max: 128, message: "最长 128 字符" }]}>
                <Input placeholder="name@example.com" />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={saving}>保存资料</Button>
            </Form>
          </>
        ) : <span>加载中…</span>}
      </Card>

      <Card title={<Space><LockOutlined /> 修改密码</Space>} style={{ marginBottom: 16 }}>
        {isSso ? (
          <Alert type="info" showIcon message="OIDC 单点登录账号" description="密码由身份提供方（IdP）管理，请在 IdP 侧修改。" />
        ) : (
          <Form form={pwdForm} layout="vertical" onFinish={onChangePwd} style={{ maxWidth: 420 }}>
            <Form.Item label="当前密码" name="old_password" rules={[{ required: true, message: "请输入当前密码" }]}>
              <Input.Password placeholder="当前密码" />
            </Form.Item>
            <Form.Item label="新密码" name="new_password" rules={[{ required: true, min: 6, message: "至少 6 位" }]}>
              <Input.Password placeholder="新密码" />
            </Form.Item>
            <Form.Item label="确认新密码" dependencies={["new_password"]} rules={[
              ({ getFieldValue }) => ({
                validator: (_, v) => v && v !== getFieldValue("new_password")
                  ? Promise.reject(new Error("两次输入不一致"))
                  : Promise.resolve(),
              }),
            ]}>
              <Input.Password placeholder="再输一遍新密码" />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={saving}>修改密码</Button>
          </Form>
        )}
      </Card>

      <Card title={<Space><SafetyOutlined /> 两步验证（2FA）</Space>}>
        {twofa?.enabled ? (
          <Space direction="vertical">
            <Tag color="green">已启用</Tag>
            <span style={{ color: "#888" }}>登录时需要输入动态验证码</span>
          </Space>
        ) : (
          <Space direction="vertical">
            <Tag color="orange">未启用</Tag>
            <span style={{ color: "#888" }}>建议启用，提升账号安全性（设置入口：安全设置向导）</span>
          </Space>
        )}
      </Card>
    </div>
  );
}
