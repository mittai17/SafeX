'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Card, Typography, Button, Space, Row, Col, Statistic, Alert, Select } from 'antd';
import { FileTextOutlined, DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import { apiFetch } from '@/lib/api';

const { Title, Text } = Typography;

export default function ReportsPage() {
    const [summary, setSummary] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [period, setPeriod] = useState(30);

    const fetchSummary = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiFetch(`/api/v1/reports/executive-summary?days=${period}`, { auth: true });
            if (res.ok) {
                setSummary(await res.json());
            } else {
                setError('Failed to load report');
            }
        } catch (e) {
            setError('Failed to load report');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSummary();
    }, [period]);

    const exportAlertsCsv = async () => {
        try {
            const res = await apiFetch(`/api/v1/reports/alerts/csv?days=${period}`, { auth: true });
            if (!res.ok) return;
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'cyberguard_alerts_export.csv';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (e) {
            console.error(e);
        }
    };

    const s = summary?.summary || {};
    const recs = summary?.recommendations || [];

    return (
        <MainLayout>
            <Space direction="vertical" style={{ width: '100%' }} size="large">
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
                    <div>
                        <Title level={2} style={{ margin: 0 }}>
                            <FileTextOutlined style={{ marginRight: 12, color: '#58a6ff' }} />
                            Reports
                        </Title>
                        <Text type="secondary">Executive summary and export for compliance and stakeholders.</Text>
                    </div>
                    <Space>
                        <Select value={period} onChange={setPeriod} options={[
                            { value: 7, label: 'Last 7 days' },
                            { value: 30, label: 'Last 30 days' },
                            { value: 90, label: 'Last 90 days' },
                        ]} style={{ width: 140 }} />
                        <Button icon={<ReloadOutlined />} onClick={fetchSummary} loading={loading}>Refresh</Button>
                    </Space>
                </div>

                {error && <Alert type="warning" showIcon message={error} />}

                <Row gutter={[24, 24]}>
                    <Col span={24}>
                        <Card className="glass-panel" title="Executive Summary" loading={loading} style={{ borderRadius: '12px' }}>
                            {summary && (
                                <>
                                    <Row gutter={[24, 24]} style={{ marginBottom: 24 }}>
                                        <Col xs={12} sm={6}>
                                            <Statistic title="Total Assets" value={s.total_assets || 0} />
                                        </Col>
                                        <Col xs={12} sm={6}>
                                            <Statistic title="Online" value={s.online_assets || 0} />
                                        </Col>
                                        <Col xs={12} sm={6}>
                                            <Statistic title="Alerts (period)" value={s.alerts_total || 0} />
                                        </Col>
                                        <Col xs={12} sm={6}>
                                            <Statistic title="Open Vulnerabilities" value={s.total_vulnerabilities || 0} />
                                        </Col>
                                    </Row>
                                    <div style={{ marginBottom: 16 }}>
                                        <Text strong>Alerts by severity</Text>
                                        <pre style={{ background: 'rgba(13,17,23,0.5)', padding: 12, borderRadius: 8, marginTop: 8 }}>
                                            {JSON.stringify(s.alerts_by_severity || {}, null, 2)}
                                        </pre>
                                    </div>
                                    {recs.length > 0 && (
                                        <div>
                                            <Text strong>Recommendations</Text>
                                            <ul style={{ marginTop: 8, paddingLeft: 20 }}>
                                                {recs.map((r: string, i: number) => (
                                                    <li key={i}>{r}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                    <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 16 }}>
                                        Generated: {summary.generated_at ? new Date(summary.generated_at).toLocaleString() : '—'}
                                    </Text>
                                </>
                            )}
                        </Card>
                    </Col>
                    <Col span={24}>
                        <Card className="glass-panel" title="Export" style={{ borderRadius: '12px' }}>
                            <Space>
                                <Button type="primary" icon={<DownloadOutlined />} onClick={exportAlertsCsv}>
                                    Export Alerts (CSV)
                                </Button>
                                <Text type="secondary">Download alerts for the selected period for compliance and archival.</Text>
                            </Space>
                        </Card>
                    </Col>
                </Row>
            </Space>
        </MainLayout>
    );
}
