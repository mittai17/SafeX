
'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Typography, Space, Button, Input, Alert } from 'antd';
import { DesktopOutlined } from '@ant-design/icons';
import { apiFetch } from '@/lib/api';
import { exportCsv } from '@/lib/exportCsv';
import { DownloadOutlined } from '@ant-design/icons';

const { Title } = Typography;

export default function AssetsPage() {
    const [assets, setAssets] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<string | null>(null);
    const [query, setQuery] = useState('');

    useEffect(() => {
        const fetchAssets = async () => {
            try {
                const res = await apiFetch('/api/v1/assets/', { auth: true });
                if (res.ok) {
                    const json = await res.json();
                    setAssets(json);
                } else {
                    setError('Failed to load assets');
                }
            } catch (e) {
                console.error(e);
                setError('Failed to load assets');
            } finally {
                setLoading(false);
                setLastUpdated(new Date().toISOString());
            }
        };
        fetchAssets();
    }, []);

    const filteredAssets = assets.filter((asset) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        const hay = `${asset.hostname || ''} ${asset.ip_address || ''}`.toLowerCase();
        return hay.includes(q);
    });

    const columns = [
        {
            title: 'Hostname',
            dataIndex: 'hostname',
            key: 'hostname',
        },
        {
            title: 'IP Address',
            dataIndex: 'ip_address',
            key: 'ip_address',
        },
        {
            title: 'OS',
            dataIndex: 'os_info',
            key: 'os_info',
            render: (os: any) => JSON.stringify(os)
        },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            render: (status: string) => (
                <Tag color={status === 'Online' ? 'green' : 'red'}>{status}</Tag>
            )
        },
        {
            title: 'Last Seen',
            dataIndex: 'last_heartbeat',
            key: 'last_heartbeat',
            render: (ts: string) => ts ? new Date(ts).toLocaleString() : 'Never'
        }
    ];

    return (
        <MainLayout>
            <Space direction="vertical" style={{ width: '100%' }} size="large">
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <Title level={2} style={{ margin: 0 }}>
                        <DesktopOutlined style={{ marginRight: 12, color: '#0969da' }} />
                        Asset Inventory
                    </Title>
                </div>
                {error && (
                    <Alert type="warning" showIcon message="Assets unavailable" description={error} />
                )}
                {!loading && !error && filteredAssets.length === 0 && (
                    <Alert type="info" showIcon message="No assets yet" description="Waiting for agents to check in." />
                )}
                <div className="glass-panel" style={{ padding: '16px 24px', borderRadius: '12px' }}>
                    <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                        <Space direction="vertical" size={0}>
                            <span>Last updated: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : 'N/A'}</span>
                        </Space>
                        <Space>
                            <Input.Search
                                placeholder="Search hostname or IP"
                                allowClear
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                style={{ width: 240 }}
                            />
                            <Button
                                icon={<DownloadOutlined />}
                                onClick={() => exportCsv('assets', filteredAssets, [
                                    { key: 'id', label: 'id' },
                                    { key: 'hostname', label: 'hostname' },
                                    { key: 'ip_address', label: 'ip_address' },
                                    { key: 'status', label: 'status' },
                                    { key: 'last_heartbeat', label: 'last_heartbeat' }
                                ])}
                            >
                                Export CSV
                            </Button>
                        </Space>
                    </Space>
                </div>
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <Table
                        dataSource={filteredAssets}
                        columns={columns}
                        rowKey="id"
                        loading={loading}
                        locale={{ emptyText: loading ? 'Loading assets...' : 'No assets found.' }}
                    />
                </div>
            </Space>
        </MainLayout>
    );
}
