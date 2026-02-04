
'use client';

import React, { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Typography, Space, Card, Switch, Input, Button, Divider, Select, Form, message, Tabs } from 'antd';
import {
    SettingOutlined,
    BellOutlined,
    SecurityScanOutlined,
    DatabaseOutlined,
    UserOutlined,
    SaveOutlined,
    RocketOutlined
} from '@ant-design/icons';

const { Title, Text, Paragraph } = Typography;

export default function SettingsPage() {
    const [messageApi, contextHolder] = message.useMessage();
    const [demoMode, setDemoMode] = useState(false);

    React.useEffect(() => {
        setDemoMode(localStorage.getItem('demoMode') === 'true');
    }, []);

    const handleSave = () => {
        messageApi.success('Settings saved successfully');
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
                    Demo Configuration
                </Title>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Text style={{ color: '#f0f6fc' }}>Enable Demo Mode</Text>
                        <br />
                        <Text style={{ color: '#8b949e', fontSize: 12 }}>Use simulated data for presentations</Text>
                    </div>
                    <Switch
                        checked={demoMode}
                        onChange={(checked) => {
                            setDemoMode(checked);
                            localStorage.setItem('demoMode', checked ? 'true' : 'false');
                            messageApi.info(`Demo Mode ${checked ? 'Enabled' : 'Disabled'}`);
                            // Trigger full page reload to apply mock data
                            setTimeout(() => window.location.reload(), 1000);
                        }}
                    />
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
        </MainLayout>
    );
}
