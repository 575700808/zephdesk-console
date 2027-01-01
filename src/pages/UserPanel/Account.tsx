import React, { useEffect, useState } from "react";
import { useI18n } from "@/i18n";
import { Card, Form, Input, Button, Typography, message, Descriptions, Tag, Space, Divider, Alert } from "antd";
import { UserOutlined, LockOutlined, SafetyOutlined } from "@ant-design/icons";

const { Title } = Typography;

export default function UserAccount() {
  const { t } = useI18n();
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
        message.success(t("user.account.saved"));
        setInfo({ ...info, nickname: v.nickname, email: v.email });
      } else message.error(res.message || t("user.account.saveFail"));
    } catch (e: any) { message.error(e.message || t("user.account.saveFail")); }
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
        message.success(t("user.account.pwdChanged"));
        pwdForm.resetFields();
      } else message.error(res.message || t("user.account.pwdFail"));
    } catch (e: any) { message.error(e.message || t("user.account.pwdFail")); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <Title level={4}><UserOutlined /> {t("user.account.title")}</Title>

      <Card title={t("user.account.profile")} style={{ marginBottom: 16 }}>
        {info ? (
          <>
            <Descriptions column={2} size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t("user.account.username")}>{info.username}</Descriptions.Item>
              <Descriptions.Item label={t("user.account.role")}>{info.role_name || (info.role_id ? `#${info.role_id}` : "-")}</Descriptions.Item>
              <Descriptions.Item label={t("user.account.group")}>{info.group_name || (info.group_id ? `#${info.group_id}` : "-")}</Descriptions.Item>
              <Descriptions.Item label={t("user.account.loginType")}>
                {isSso ? <Tag color="purple">{t("user.account.oidc")}</Tag> : <Tag color="green">{t("user.account.local")}</Tag>}
              </Descriptions.Item>
            </Descriptions>
            <Form form={profileForm} layout="vertical" onFinish={onProfile} style={{ maxWidth: 420 }}>
              <Form.Item label={t("user.account.nickname")} name="nickname" rules={[{ max: 64, message: "Max 64" }]}>
                <Input />
              </Form.Item>
              <Form.Item label={t("user.account.email")} name="email" rules={[{ max: 128, message: "Max 128" }]}>
                <Input placeholder="name@example.com" />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={saving}>{t("user.account.save")}</Button>
            </Form>
          </>
        ) : <span>加载中…</span>}
      </Card>

      <Card title={<Space><LockOutlined /> {t("user.account.pwdTitle")}</Space>} style={{ marginBottom: 16 }}>
        {isSso ? (
          <Alert type="info" showIcon message={t("user.account.oidcPwdTitle")} description={t("user.account.oidcPwdDesc")} />
        ) : (
          <Form form={pwdForm} layout="vertical" onFinish={onChangePwd} style={{ maxWidth: 420 }}>
            <Form.Item label={t("user.account.curPwd")} name="old_password" rules={[{ required: true, message: t("user.account.pwdRequired") }]}>
              <Input.Password />
            </Form.Item>
            <Form.Item label={t("user.account.newPwd")} name="new_password" rules={[{ required: true, min: 6, message: t("user.account.pwdMin") }]}>
              <Input.Password />
            </Form.Item>
            <Form.Item label="确认新密码" dependencies={["new_password"]} rules={[
              ({ getFieldValue }) => ({
                validator: (_, v) => v && v !== getFieldValue("new_password")
                  ? Promise.reject(new Error(t("user.account.pwdMismatch")))
                  : Promise.resolve(),
              }),
            ]}>
              <Input.Password />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={saving}>{t("user.account.pwdTitle")}</Button>
          </Form>
        )}
      </Card>

      <Card title={<Space><SafetyOutlined /> {t("user.account.2fa")}</Space>}>
        {twofa?.enabled ? (
          <Space direction="vertical">
            <Tag color="green">{t("user.account.2faOn")}</Tag>
            <span style={{ color: "#888" }}>{t("user.account.2faOnDesc")}</span>
          </Space>
        ) : (
          <Space direction="vertical">
            <Tag color="orange">{t("user.account.2faOff")}</Tag>
            <span style={{ color: "#888" }}>{t("user.account.2faOffDesc")}</span>
          </Space>
        )}
      </Card>
    </div>
  );
}
