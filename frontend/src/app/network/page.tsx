'use client';

import React, { useEffect, useMemo, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Typography, Space, Button, Modal, message, Tabs, Input, Alert } from 'antd';
import { GlobalOutlined, SecurityScanOutlined, StopOutlined, DownloadOutlined, AreaChartOutlined } from '@ant-design/icons';
import { apiFetch } from '@/lib/api';
import { exportCsv } from '@/lib/exportCsv';
import HistoryChart from '@/components/dashboard/HistoryChart';

const { Title, Text } = Typography;

export default function NetworkPage() {
    const [devices, setDevices] = useState<any[]>([]);
    const [connections, setConnections] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [connLoading, setConnLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<string | null>(null);
    const [connQuery, setConnQuery] = useState('');
    const [selectedAsset, setSelectedAsset] = useState<any>(null);
    const [firewallRules, setFirewallRules] = useState<string>('');
    const [firewallLoading, setFirewallLoading] = useState(false);
    const [isFirewallModalVisible, setIsFirewallModalVisible] = useState(false);
    const [messageApi, contextHolder] = message.useMessage();

    useEffect(() => {
        const fetchNetwork = async () => {
            try {
                setError(null);
                const res = await apiFetch('/api/dashboard', { auth: true });
                if (res.ok) {
                    const json = await res.json();
                    setDevices(json.devices || []);
                    if (json.devices && json.devices.length > 0) {
                        // Auto-select first active device for connection view
                        fetchConnections(json.devices[0]);
                    }
                } else {
                    setError('Failed to load network data');
                }
            } catch (e) {
                console.error(e);
                setError('Failed to load network data');
            } finally {
                setLoading(false);
                setLastUpdated(new Date().toISOString());
            }
        };
        fetchNetwork();
    }, []);

    const fetchConnections = async (asset: any) => {
        setSelectedAsset(asset);
        setConnLoading(true);
        try {
            const res = await apiFetch(`/api/v1/assets/${asset.asset_id}/connections`, { auth: true });
            if (res.ok) {
                setConnections(await res.json());
            } else {
                setConnections([]);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setConnLoading(false);
        }
    };

    const blockIp = async (ip: string) => {
        if (!selectedAsset) return;
        messageApi.loading({ content: `Blocking ${ip} on firewall...`, key: 'block' });

        try {
            // Send command to agent
            const res = await apiFetch(`/api/v1/assets/${selectedAsset.asset_id}/command`, {
                method: 'POST',
                auth: true,
                json: { command: `block_ip_${ip}` }
            });
            if (res.ok) {
                messageApi.success({ content: `Firewall rule sent to block ${ip}`, key: 'block' });
            } else {
                messageApi.error({ content: 'Failed to send block command', key: 'block' });
            }
        } catch (e) {
            messageApi.error({ content: 'Error blocking IP', key: 'block' });
        }
    };
    const togglePanicMode = async (enabled: boolean) => {
        if (!selectedAsset) return;
        const cmd = enabled ? 'panic_mode' : 'disable_panic_mode';
        messageApi.loading({ content: `${enabled ? 'Enabling' : 'Disabling'} Panic Mode...`, key: 'panic' });

        try {
            const res = await apiFetch(`/api/v1/assets/${selectedAsset.asset_id}/command`, {
                method: 'POST',
                auth: true,
                json: { command: cmd }
            });
            if (res.ok) {
                messageApi.success({ content: `Panic mode ${enabled ? 'enabled' : 'disabled'} on ${selectedAsset.hostname}`, key: 'panic' });
            } else {
                messageApi.error({ content: 'Failed to send panic command', key: 'panic' });
            }
        } catch (e) {
            messageApi.error({ content: 'Error toggling panic mode', key: 'panic' });
        }
    };

    const fetchFirewallRules = async () => {
        if (!selectedAsset) return;
        setFirewallLoading(true);
        setIsFirewallModalVisible(true);
        try {
            const res = await apiFetch(`/api/v1/forensics/evidence?hostname=${selectedAsset.hostname}&evidence_type=firewall_rules`, { auth: true });
            if (res.ok) {
                const data = await res.json();
                if (data.length > 0) {
                    setFirewallRules(data[0].content);
                } else {
                    setFirewallRules('No firewall rules found in recent snapshots.');
                }
            }
        } catch (e) {
            messageApi.error('Error fetching firewall rules');
        } finally {
            setFirewallLoading(false);
        }
    };

    const unblockIp = async (ip: string) => {
        if (!selectedAsset) return;
        messageApi.loading({ content: `Unblocking ${ip}...`, key: 'unblock' });
        try {
            const res = await apiFetch(`/api/v1/assets/${selectedAsset.asset_id}/command`, {
                method: 'POST',
                auth: true,
                json: { command: `unblock_ip_${ip}` }
            });
            if (res.ok) {
                messageApi.success({ content: `Unblock command sent for ${ip}`, key: 'unblock' });
            } else {
                messageApi.error({ content: 'Failed to unblock IP', key: 'unblock' });
            }
        } catch (e) {
            messageApi.error({ content: 'Error unblocking IP', key: 'unblock' });
        }
    };

    const tableData = useMemo(() => {
        return devices.map((d: any) => ({
            asset_id: d.asset_id,
            hostname: d.hostname,
            ip: d.ip,
            status: d.status,
            net_sent: d.network_sent_kbps || 0,
            net_recv: d.network_recv_kbps || 0,
            total: (d.network_sent_kbps || 0) + (d.network_recv_kbps || 0),
            last_seen: d.timestamp
        })).sort((a: any, b: any) => b.total - a.total);
    }, [devices]);

    const deviceColumns = [
        { title: 'Hostname', dataIndex: 'hostname', key: 'hostname', render: (t: string, r: any) => <a onClick={() => fetchConnections(r)}>{t}</a> },
        { title: 'IP', dataIndex: 'ip', key: 'ip' },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            render: (s: string) => <Tag color={s === 'Online' ? 'green' : s === 'Quarantined' ? 'red' : 'default'}>{s}</Tag>
        },
        { title: 'Total (KB/s)', dataIndex: 'total', key: 'total' },
        {
            title: 'Last Seen',
            dataIndex: 'last_seen',
            key: 'last_seen',
            render: (ts: string) => ts ? new Date(ts).toLocaleString() : '—'
        },
        {
            title: 'Action',
            key: 'action',
            render: (_: any, r: any) => <Button size="small" onClick={() => fetchConnections(r)}>Analyze</Button>
        }
    ];

    const connColumns = [
        { title: 'Process', dataIndex: 'process', key: 'process', render: (t: string, r: any) => <span>{t} <span style={{ fontSize: 10, color: '#888' }}>({r.pid})</span></span> },
        { title: 'Local', dataIndex: 'local', key: 'local' },
        { title: 'Remote', dataIndex: 'remote', key: 'remote' },
        { title: 'State', dataIndex: 'status', key: 'status' },
        {
            title: 'Risk',
            dataIndex: 'risk_score',
            key: 'risk',
            render: (score: number, r: any) => (
                <Space>
                    <Tag color={score > 50 ? 'red' : score > 20 ? 'orange' : 'green'}>{score}</Tag>
                    {r.risk_details && <span style={{ fontSize: 10 }}>{r.risk_details}</span>}
                </Space>
            )
        },
        {
            title: 'Firewall',
            key: 'firewall',
            render: (_: any, r: any) => {
                const ip = r.remote.split(':')[0];
                if (ip === '0.0.0.0' || ip === '127.0.0.1' || ip === '*') return null;
                return (
                    <Button
                        type="primary"
                        danger
                        size="small"
                        icon={<StopOutlined />}
                        onClick={() => blockIp(ip)}
                    >
                        Block IP
                    </Button>
                );
            }
        }
    ];

    const filteredConnections = useMemo(() => {
        const q = connQuery.trim().toLowerCase();
        if (!q) return connections;
        return connections.filter((c: any) => {
            const hay = `${c.process || ''} ${c.local || ''} ${c.remote || ''} ${c.status || ''}`.toLowerCase();
            return hay.includes(q);
        });
    }, [connections, connQuery]);

    return (
        <MainLayout>
            {contextHolder}
            <Space orientation="vertical" style={{ width: '100%' }} size="large">
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <Title level={2} style={{ margin: 0 }}>
                        <GlobalOutlined style={{ marginRight: 12, color: '#0969da' }} />
                        Advanced Network & Firewall
                    </Title>
                    <Text type="secondary">Deep packet inspection, connection tracking, and active firewall management.</Text>
                </div>
                {error && (
                    <Alert type="warning" showIcon message="Network data unavailable" description={error} />
                )}
                <div className="glass-panel" style={{ padding: '12px 24px', borderRadius: '12px' }}>
                    <Text type="secondary">Last updated: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : 'N/A'}</Text>
                </div>

                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <Tabs
                        defaultActiveKey="overview"
                        items={[
                            {
                                key: 'overview',
                                label: 'Fleet Overview',
                                children: (
                                    <Table
                                        dataSource={tableData}
                                        columns={deviceColumns}
                                        rowKey="hostname"
                                        loading={loading}
                                    />
                                )
                            },
                            {
                                key: 'analysis',
                                label: selectedAsset ? `Analysis: ${selectedAsset.hostname}` : 'Analysis',
                                children: (
                                    <div>
                                        <div style={{ marginBottom: 24, padding: '16px', borderRadius: '12px', background: 'rgba(255, 255, 255, 0.02)' }}>
                                            <Title level={5}>
                                                <AreaChartOutlined style={{ marginRight: 8 }} />
                                                Network Traffic History (KB/s)
                                            </Title>
                                            <HistoryChart
                                                data={selectedAsset?.history || []}
                                                title=""
                                            />
                                        </div>
                                        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <Title level={4}>Active Connections from {selectedAsset?.ip}</Title>
                                            <Space>
                                                <Input.Search
                                                    placeholder="Filter connections"
                                                    allowClear
                                                    value={connQuery}
                                                    onChange={(e) => setConnQuery(e.target.value)}
                                                    style={{ width: 220 }}
                                                />
                                                <Button
                                                    icon={<SecurityScanOutlined />}
                                                    onClick={fetchFirewallRules}
                                                >
                                                    View Rules
                                                </Button>
                                                <Button
                                                    icon={<DownloadOutlined />}
                                                    onClick={() => exportCsv('connections', filteredConnections, [
                                                        { key: 'process', label: 'process' },
                                                        { key: 'pid', label: 'pid' },
                                                        { key: 'local', label: 'local' },
                                                        { key: 'remote', label: 'remote' },
                                                        { key: 'status', label: 'status' },
                                                        { key: 'risk_score', label: 'risk_score' }
                                                    ])}
                                                >
                                                    Export CSV
                                                </Button>
                                                <Button
                                                    type="primary"
                                                    icon={<SecurityScanOutlined />}
                                                    danger
                                                    onClick={() => togglePanicMode(true)}
                                                >
                                                    Panic Mode (Block All)
                                                </Button>
                                                <Button
                                                    onClick={() => togglePanicMode(false)}
                                                >
                                                    Disable Panic
                                                </Button>
                                            </Space>
                                        </div>
                                        <Table
                                            dataSource={filteredConnections}
                                            columns={connColumns}
                                            rowKey={(r) => `${r.pid}-${r.local}-${r.remote}`}
                                            loading={connLoading}
                                            pagination={{ pageSize: 10 }}
                                            locale={{ emptyText: connLoading ? 'Loading connections...' : 'No connections found.' }}
                                        />
                                    </div>
                                )
                            }
                        ]}
                    />
                </div>
            </Space>

            <Modal
                title={`Firewall Rules: ${selectedAsset?.hostname}`}
                open={isFirewallModalVisible}
                onCancel={() => setIsFirewallModalVisible(false)}
                footer={[
                    <Button key="close" onClick={() => setIsFirewallModalVisible(false)}>Close</Button>
                ]}
                width={800}
                styles={{
                    body: {
                        background: '#0d1117',
                        padding: '16px',
                        borderRadius: '8px',
                        color: '#e6edf3',
                        fontFamily: "'JetBrains Mono', 'Fira Code', monospace"
                    }
                }}
            >
                {firewallLoading ? (
                    <Text style={{ color: '#8b949e' }}>Loading latest firewall rules...</Text>
                ) : (
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap', maxHeight: '60vh', overflow: 'auto' }}>
                        {firewallRules}
                    </pre>
                )}
            </Modal>
        </MainLayout>
    );
}
