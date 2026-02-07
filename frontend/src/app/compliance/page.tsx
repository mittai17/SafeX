'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Card, Typography, Row, Col, Tag, Progress, Alert, Button } from 'antd';
import { SafetyCertificateOutlined, ReloadOutlined } from '@ant-design/icons';
import { apiFetch } from '@/lib/api';

const { Title, Text } = Typography;

export default function CompliancePage() {
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiFetch('/api/v1/compliance/summary?days=30', { auth: true });
            if (res.ok) {
                setData(await res.json());
            } else {
                setError('Failed to load compliance summary');
            }
        } catch (e) {
            setError('Failed to load compliance summary');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const frameworks = data?.frameworks || [];
    const findings = data?.findings || { by_severity: {} };

    return (
        <MainLayout>
            <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', marginBottom: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
                    <div>
                        <Title level={2} style={{ margin: 0 }}>
                            <SafetyCertificateOutlined style={{ marginRight: 12, color: '#52c41a' }} />
                            Compliance
                        </Title>
                        <Text type="secondary">Framework alignment and finding overview for audits.</Text>
                    </div>
                    <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>Refresh</Button>
                </div>
            </div>

            {error && <Alert type="warning" showIcon message={error} style={{ marginBottom: 16 }} />}

            <Row gutter={[24, 24]}>
                {data?.fleet && (
                    <Col xs={24} md={8}>
                        <Card className="glass-panel" title="Fleet" style={{ borderRadius: '12px' }}>
                            <Row gutter={16}>
                                <Col span={12}>
                                    <Text type="secondary">Assets</Text>
                                    <div style={{ fontSize: 24, fontWeight: 600 }}>{data.fleet.total_assets}</div>
                                </Col>
                                <Col span={12}>
                                    <Text type="secondary">Online</Text>
                                    <div style={{ fontSize: 24, fontWeight: 600, color: '#52c41a' }}>{data.fleet.online}</div>
                                </Col>
                            </Row>
                        </Card>
                    </Col>
                )}
                {findings.by_severity && (
                    <Col xs={24} md={16}>
                        <Card className="glass-panel" title="Findings by Severity" style={{ borderRadius: '12px' }}>
                            <Row gutter={[16, 8]}>
                                {['Critical', 'High', 'Medium', 'Low'].map((sev) => (
                                    <Col key={sev} xs={12} sm={6}>
                                        <Tag color={sev === 'Critical' ? 'red' : sev === 'High' ? 'orange' : sev === 'Medium' ? 'gold' : 'green'}>
                                            {sev}: {findings.by_severity[sev] ?? 0}
                                        </Tag>
                                    </Col>
                                ))}
                            </Row>
                            <div style={{ marginTop: 12 }}>
                                <Text type="secondary">Total alerts: {findings.total_alerts ?? 0} · Vulnerabilities: {findings.total_vulnerabilities ?? 0}</Text>
                            </div>
                        </Card>
                    </Col>
                )}
                {frameworks.map((fw: any) => (
                    <Col xs={24} md={12} key={fw.id}>
                        <Card
                            className="glass-panel"
                            title={fw.name}
                            style={{ borderRadius: '12px' }}
                            extra={<Tag color={fw.status === 'compliant' ? 'green' : 'orange'}>{fw.status}</Tag>}
                        >
                            <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>{fw.description}</Text>
                            <Progress
                                percent={fw.total_controls ? Math.round((fw.assessed / fw.total_controls) * 100) : 0}
                                status={fw.findings > 0 ? 'exception' : 'success'}
                                format={() => `${fw.assessed}/${fw.total_controls} assessed`}
                            />
                            <Text style={{ marginTop: 8, display: 'block' }}>Findings: {fw.findings}</Text>
                        </Card>
                    </Col>
                ))}
            </Row>
        </MainLayout>
    );
}
