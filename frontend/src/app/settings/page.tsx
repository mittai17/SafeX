
'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Typography, Space, Card, Switch, Input, Button, Divider, Select, Form, message, Tabs, List, Modal } from 'antd';
import {
    SettingOutlined,
    BellOutlined,
    SecurityScanOutlined,
    DatabaseOutlined,
    UserOutlined,
    SaveOutlined,
    RocketOutlined,
    LinkOutlined,
    KeyOutlined,
    PlusOutlined,
    DeleteOutlined
} from '@ant-design/icons';
import { apiFetch } from '@/lib/api';

const { Title, Text, Paragraph } = Typography;

export default function SettingsPage() {
    const [messageApi, contextHolder] = message.useMessage();
    const [webhookUrl, setWebhookUrl] = useState('');
    const [webhookSaving, setWebhookSaving] = useState(false);
    const [apiKeys, setApiKeys] = useState<any[]>([]);
    const [apiKeyLoading, setApiKeyLoading] = useState(false);
    const [newKeyName, setNewKeyName] = useState('');
    const [createKeyModalOpen, setCreateKeyModalOpen] = useState(false);
    const [createdKey, setCreatedKey] = useState<string | null>(null);

    const loadWebhook = async () => {
        try {
            const res = await apiFetch('/api/v1/settings/webhook', { auth: true });
            if (res.ok) {
                const data = await res.json();
                setWebhookUrl(data.webhook_url || '');
            }
        } catch (e) {
            console.error(e);
        }
    };
    const loadApiKeys = async () => {
        setApiKeyLoading(true);
        try {
            const res = await apiFetch('/api/v1/settings/api-keys', { auth: true });
            if (res.ok) setApiKeys(await res.json());
        } catch (e) {
            console.error(e);
        } finally {
            setApiKeyLoading(false);
        }
    };
    useEffect(() => {
        loadWebhook();
        loadApiKeys();
    }, []);

    const handleSave = () => {
        messageApi.success('Settings saved successfully');
    };
    const handleSaveWebhook = async () => {
        setWebhookSaving(true);
        try {
            const res = await apiFetch('/api/v1/settings/webhook', {
                method: 'PUT',
                auth: true,
                json: { webhook_url: webhookUrl || null }
            });
            if (res.ok) {
                messageApi.success('Webhook URL updated');
                loadWebhook();
            } else {
                messageApi.error('Failed to update webhook');
            }
        } catch (e) {
            messageApi.error('Failed to update webhook');
        } finally {
            setWebhookSaving(false);
        }
    };
    const handleCreateApiKey = async () => {
        if (!newKeyName.trim()) {
            messageApi.warning('Enter a name for the key');
            return;
        }
        try {
            const res = await apiFetch('/api/v1/settings/api-keys', {
                method: 'POST',
                auth: true,
                json: { name: newKeyName.trim() }
            });
            if (res.ok) {
                const data = await res.json();
                setCreatedKey(data.key);
                messageApi.success('API key created. Save it now; it will not be shown again.');
                loadApiKeys();
            } else {
                messageApi.error('Failed to create API key');
            }
        } catch (e) {
            messageApi.error('Failed to create API key');
        }
    };
    const handleRevokeKey = async (id: string) => {
        try {
            const res = await apiFetch(`/api/v1/settings/api-keys/${id}`, { method: 'DELETE', auth: true });
            if (res.ok) {
                messageApi.success('API key revoked');
                loadApiKeys();
            }
        } catch (e) {
            messageApi.error('Failed to revoke key');
        }
    };

    const generalSettings = (
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Card className="glass-panel" style={{ borderRadius: '12px' }}>
                <Title level={4} style={{ color: '#f0f6fc', marginBottom: 24 }}>
                    <UserOutlined style={{ marginRight: 8 }} />
                    Organization Details
                </Title>
                <Form layout="vertical">
                    <Form.Item label={<span style={{ color: '#8b949e' }}>Organization Name</span>}>
                        <Input
                            defaultValue="Default Corp"
                            style={{
                                background: 'rgba(13,17,23,0.5)',
                                borderColor: '#30363d',
                                color: '#f0f6fc'
                            }}
                        />
                    </Form.Item>
                    <Form.Item label={<span style={{ color: '#8b949e' }}>Subscription Tier</span>}>
                        <Select
                            defaultValue="free"
                            style={{ width: '100%' }}
                            options={[
                                { value: 'free', label: 'Free' },
                                { value: 'pro', label: 'Pro' },
                                { value: 'enterprise', label: 'Enterprise' }
                            ]}
                        />
                    </Form.Item>
                </Form>
            </Card>

            <Card className="glass-panel" style={{ borderRadius: '12px' }}>
                <Title level={4} style={{ color: '#f0f6fc', marginBottom: 24 }}>
                    <DatabaseOutlined style={{ marginRight: 8 }} />
                    Data Retention
                </Title>
                <Form layout="vertical">
                    <Form.Item label={<span style={{ color: '#8b949e' }}>Metrics Retention (days)</span>}>
                        <Input
                            type="number"
                            defaultValue={30}
                            style={{
                                background: 'rgba(13,17,23,0.5)',
                                borderColor: '#30363d',
                                color: '#f0f6fc',
                                width: 200
                            }}
                        />
                    </Form.Item>
                    <Form.Item label={<span style={{ color: '#8b949e' }}>Evidence Retention (days)</span>}>
                        <Input
                            type="number"
                            defaultValue={365}
                            style={{
                                background: 'rgba(13,17,23,0.5)',
                                borderColor: '#30363d',
                                color: '#f0f6fc',
                                width: 200
                            }}
                        />
                    </Form.Item>
                </Form>
            </Card>

            <Card className="glass-panel" style={{ borderRadius: '12px' }}>
                <Title level={4} style={{ color: '#f0f6fc', marginBottom: 24 }}>
                    <RocketOutlined style={{ marginRight: 8 }} />
                    Data Mode
                </Title>
                <div>
                    <Text style={{ color: '#f0f6fc' }}>Live telemetry only</Text>
                    <br />
                    <Text style={{ color: '#8b949e', fontSize: 12 }}>
                        Dashboards now reflect actual system data from your environment.
                    </Text>
                </div>
            </Card>
        </Space>
    );

    const alertSettings = (
        <Card className="glass-panel" style={{ borderRadius: '12px' }}>
            <Title level={4} style={{ color: '#f0f6fc', marginBottom: 24 }}>
                <BellOutlined style={{ marginRight: 8 }} />
                Alert Configuration
            </Title>
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Text style={{ color: '#f0f6fc' }}>Email Notifications</Text>
                        <br />
                        <Text style={{ color: '#8b949e', fontSize: 12 }}>Receive alerts via email</Text>
                    </div>
                    <Switch defaultChecked />
                </div>
                <Divider style={{ borderColor: '#30363d', margin: '12px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Text style={{ color: '#f0f6fc' }}>Critical Alerts Only</Text>
                        <br />
                        <Text style={{ color: '#8b949e', fontSize: 12 }}>Only notify for critical severity</Text>
                    </div>
                    <Switch />
                </div>
                <Divider style={{ borderColor: '#30363d', margin: '12px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Text style={{ color: '#f0f6fc' }}>Agent Offline Alerts</Text>
                        <br />
                        <Text style={{ color: '#8b949e', fontSize: 12 }}>Alert when agents go offline</Text>
                    </div>
                    <Switch defaultChecked />
                </div>
                <Divider style={{ borderColor: '#30363d', margin: '12px 0' }} />
                <Form.Item label={<span style={{ color: '#8b949e' }}>Alert Threshold (CPU %)</span>}>
                    <Input
                        type="number"
                        defaultValue={80}
                        style={{
                            background: 'rgba(13,17,23,0.5)',
                            borderColor: '#30363d',
                            color: '#f0f6fc',
                            width: 200
                        }}
                    />
                </Form.Item>
            </Space>
        </Card>
    );

    const integrationsSettings = (
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Card className="glass-panel" style={{ borderRadius: '12px' }}>
                <Title level={4} style={{ color: '#f0f6fc', marginBottom: 24 }}>
                    <LinkOutlined style={{ marginRight: 8 }} />
                    Webhook (Slack, Teams, etc.)
                </Title>
                <Text style={{ color: '#8b949e', display: 'block', marginBottom: 12 }}>
                    Critical alerts are POSTed to this URL as JSON. Use for Slack incoming webhooks or Microsoft Teams.
                </Text>
                <Space.Compact style={{ width: '100%', maxWidth: 480 }}>
                    <Input
                        placeholder="https://hooks.slack.com/..."
                        value={webhookUrl}
                        onChange={(e) => setWebhookUrl(e.target.value)}
                        style={{ background: 'rgba(13,17,23,0.5)', borderColor: '#30363d', color: '#f0f6fc' }}
                    />
                    <Button type="primary" onClick={handleSaveWebhook} loading={webhookSaving}>Save</Button>
                </Space.Compact>
            </Card>
            <Card className="glass-panel" style={{ borderRadius: '12px' }}>
                <Title level={4} style={{ color: '#f0f6fc', marginBottom: 24 }}>
                    <KeyOutlined style={{ marginRight: 8 }} />
                    API Keys
                </Title>
                <Text style={{ color: '#8b949e', display: 'block', marginBottom: 12 }}>
                    Create API keys for programmatic access. Use the key in the Authorization header as Bearer &lt;key&gt;.
                </Text>
                <Button type="primary" icon={<PlusOutlined />} onClick={() => { setNewKeyName(''); setCreatedKey(null); setCreateKeyModalOpen(true); }} style={{ marginBottom: 16 }}>
                    Create API Key
                </Button>
                <List
                    loading={apiKeyLoading}
                    dataSource={apiKeys}
                    renderItem={(item) => (
                        <List.Item
                            actions={[<Button key="revoke" type="text" danger icon={<DeleteOutlined />} onClick={() => handleRevokeKey(item.id)}>Revoke</Button>]}
                        >
                            <List.Item.Meta title={item.name} description={`${item.prefix} · Created ${item.created_at ? new Date(item.created_at).toLocaleDateString() : ''}`} />
                        </List.Item>
                    )}
                    locale={{ emptyText: 'No API keys yet' }}
                />
            </Card>
        </Space>
    );

    const securitySettings = (
        <Card className="glass-panel" style={{ borderRadius: '12px' }}>
            <Title level={4} style={{ color: '#f0f6fc', marginBottom: 24 }}>
                <SecurityScanOutlined style={{ marginRight: 8 }} />
                Security Settings
            </Title>
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Text style={{ color: '#f0f6fc' }}>Two-Factor Authentication</Text>
                        <br />
                        <Text style={{ color: '#8b949e', fontSize: 12 }}>Require 2FA for all users</Text>
                    </div>
                    <Switch />
                </div>
                <Divider style={{ borderColor: '#30363d', margin: '12px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Text style={{ color: '#f0f6fc' }}>Agent TLS Verification</Text>
                        <br />
                        <Text style={{ color: '#8b949e', fontSize: 12 }}>Verify agent TLS certificates</Text>
                    </div>
                    <Switch defaultChecked />
                </div>
                <Divider style={{ borderColor: '#30363d', margin: '12px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Text style={{ color: '#f0f6fc' }}>Audit Logging</Text>
                        <br />
                        <Text style={{ color: '#8b949e', fontSize: 12 }}>Log all user actions</Text>
                    </div>
                    <Switch defaultChecked />
                </div>
            </Space>
        </Card>
    );

    const tabItems = [
        { key: 'general', label: 'General', children: generalSettings },
        { key: 'alerts', label: 'Alerts', children: alertSettings },
        { key: 'integrations', label: 'Integrations', children: integrationsSettings },
        { key: 'security', label: 'Security', children: securitySettings },
    ];

    return (
        <MainLayout>
            {contextHolder}
            <Space direction="vertical" style={{ width: '100%' }} size="large">
                <div className="glass-panel" style={{
                    padding: '24px',
                    borderRadius: '12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                }}>
                    <div>
                        <Title level={2} style={{ margin: 0, textShadow: '0 0 10px rgba(88, 166, 255, 0.3)' }}>
                            <SettingOutlined style={{ marginRight: 12, color: '#58a6ff' }} />
                            Settings
                        </Title>
                        <Text style={{ color: '#8b949e' }}>
                            Configure your CyberGuard platform
                        </Text>
                    </div>
                    <Button
                        type="primary"
                        icon={<SaveOutlined />}
                        onClick={handleSave}
                        style={{
                            background: 'linear-gradient(135deg, #238636 0%, #2ea043 100%)',
                            border: 'none',
                        }}
                    >
                        Save Changes
                    </Button>
                </div>

                <Tabs
                    items={tabItems}
                    style={{ color: '#f0f6fc' }}
                />
            </Space>

            <Modal
                title="Create API Key"
                open={createKeyModalOpen}
                onCancel={() => { setCreateKeyModalOpen(false); setCreatedKey(null); }}
                footer={createdKey ? [<Button key="close" type="primary" onClick={() => { setCreateKeyModalOpen(false); setCreatedKey(null); }}>Done</Button>] : [
                    <Button key="cancel" onClick={() => setCreateKeyModalOpen(false)}>Cancel</Button>,
                    <Button key="create" type="primary" onClick={handleCreateApiKey}>Create</Button>
                ]}
            >
                {createdKey ? (
                    <div>
                        <Text type="danger" strong>Save this key now. It will not be shown again.</Text>
                        <Input.TextArea readOnly value={createdKey} rows={3} style={{ marginTop: 8, fontFamily: 'monospace' }} />
                    </div>
                ) : (
                    <Form.Item label="Key name" style={{ marginBottom: 0 }}>
                        <Input placeholder="e.g. CI/CD" value={newKeyName} onChange={(e) => setNewKeyName(e.target.value)} />
                    </Form.Item>
                )}
            </Modal>
        </MainLayout>
    );
}
