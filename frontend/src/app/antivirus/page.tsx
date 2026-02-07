'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Typography, Button, Space, Card, Row, Col, Statistic, Alert, message } from 'antd';
import { SafetyCertificateOutlined, BugOutlined, ScanOutlined, ReloadOutlined } from '@ant-design/icons';
import { apiFetch } from '@/lib/api';

const { Title, Text } = Typography;

export default function AntivirusPage() {
    const [threats, setThreats] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [lastScan, setLastScan] = useState<string>('Never');
    const [error, setError] = useState<string | null>(null);
    const [messageApi, contextHolder] = message.useMessage();

    // Fetch threats from alerts that have "Threat" or "Malware" in rule_name
    const fetchThreats = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiFetch('/api/v1/siem/alerts', { auth: true });
            if (res.ok) {
                const alerts = await res.json();
                const threatAlerts = alerts.filter((a: any) =>
                    a.rule_name.includes("Threat") || a.rule_name.includes("Malware") || a.rule_name.includes("Virus"));

                setThreats(threatAlerts.map((t: any) => ({
                    id: t.id,
                    name: t.rule_name,
                    path: t.description, // Assuming description contains path for now
                    signature: 'YARA.Match',
                    severity: t.severity,
                    detected_at: t.created_at
                })));
                setLastScan(new Date().toISOString());
            } else {
                setError('Failed to load threats');
            }
        } catch (e) {
            console.error(e);
            setError('Failed to load threats');
        } finally {
            setLoading(false);
        }
    };

    const runScan = async () => {
        setLoading(true);
        try {
            const res = await apiFetch('/api/v1/assets/scan', { auth: true, method: 'POST' });
            if (res.ok) {
                const data = await res.json();
                messageApi.success(data.message || 'Scan queued. Results will appear as threats are detected.');
                setLastScan(new Date().toISOString());
                fetchThreats();
            } else {
                const err = await res.json().catch(() => ({}));
                messageApi.error(err.detail || 'Failed to queue scan');
            }
        } catch (e) {
            messageApi.error('Failed to queue scan');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchThreats();
    }, []);

    const columns = [
        {
            title: 'Threat Name',
            dataIndex: 'name',
            key: 'name',
            render: (text: string) => <Text strong>{text}</Text>
        },
        {
            title: 'File Path / Source',
            dataIndex: 'path',
            key: 'path',
        },
        {
            title: 'Signature',
            dataIndex: 'signature',
            key: 'signature',
            render: (text: string) => <Tag color="orange">{text}</Tag>
        },
        {
            title: 'Severity',
            dataIndex: 'severity',
            key: 'severity',
            render: (sev: string) => {
                const color = sev === 'Critical' ? 'purple' : sev === 'High' ? 'red' : 'gold';
                return <Tag color={color}>{sev}</Tag>;
            }
        },
        {
            title: 'Detected At',
            dataIndex: 'detected_at',
            key: 'detected_at',
            render: (ts: string) => new Date(ts).toLocaleString()
        },
        {
            title: 'Action',
            key: 'action',
            render: () => <Button size="small" danger>Quarantine File</Button>
        }
    ];

    return (
        <MainLayout>
            {contextHolder}
            <Space direction="vertical" style={{ width: '100%' }} size="large">
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                            <Title level={2} style={{ margin: 0 }}>
                                <SafetyCertificateOutlined style={{ marginRight: 12, color: '#52c41a' }} />
                                Advanced Antivirus & Threat Intel
                            </Title>
                            <Text type="secondary">Real-time signature matching (YARA) and behavioral analysis.</Text>
                        </div>
                        <Button type="primary" size="large" icon={<ScanOutlined />} onClick={runScan}>
                            Run Deep Scan
                        </Button>
                    </div>
                </div>
                {error && (
                    <Alert type="warning" showIcon message="Threat data unavailable" description={error} />
                )}
                {!loading && !error && threats.length === 0 && (
                    <Alert type="info" showIcon message="No threats detected" description="You're all clear. Threats will appear here if detections trigger." />
                )}

                <Row gutter={[24, 24]}>
                    <Col span={8}>
                        <Card className="glass-panel" bordered={false}>
                            <Statistic
                                title="Active Threats"
                                value={threats.length}
                                valueStyle={{ color: threats.length > 0 ? '#cf222e' : '#3fb950' }}
                                prefix={<BugOutlined />}
                            />
                        </Card>
                    </Col>
                    <Col span={8}>
                        <Card className="glass-panel" bordered={false}>
                            <Statistic
                                title="Engine"
                                value="Ready"
                                prefix={<SafetyCertificateOutlined />}
                            />
                        </Card>
                    </Col>
                    <Col span={8}>
                        <Card className="glass-panel" bordered={false}>
                            <Statistic
                                title="Last Scan"
                                value={lastScan === 'Never' ? 'Never' : new Date(lastScan).toLocaleTimeString()}
                            />
                        </Card>
                    </Col>
                </Row>

                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                        <Title level={4}>Detected Threats</Title>
                        <Button icon={<ReloadOutlined />} onClick={fetchThreats}>Refresh</Button>
                    </div>
                    <Table
                        dataSource={threats}
                        columns={columns}
                        rowKey="id"
                        loading={loading}
                        locale={{ emptyText: loading ? 'Loading threats...' : 'No threats detected.' }}
                    />
                </div>
            </Space>
        </MainLayout>
    );
}
