'use client';

import React, { useEffect, useMemo, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Typography, Space } from 'antd';
import { GlobalOutlined } from '@ant-design/icons';
import { apiFetch } from '@/lib/api';

const { Title, Text } = Typography;

export default function NetworkPage() {
    const [devices, setDevices] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchNetwork = async () => {
            try {
                const res = await apiFetch('/api/dashboard', { auth: true });
                if (res.ok) {
                    const json = await res.json();
                    setDevices(json.devices || []);
                }
            } catch (e) {
                console.error(e);
            } finally {
                setLoading(false);
            }
        };
        fetchNetwork();
    }, []);

    const tableData = useMemo(() => {
        return devices.map((d: any) => ({
            hostname: d.hostname,
            ip: d.ip,
            status: d.status,
            net_sent: d.network_sent_kbps || 0,
            net_recv: d.network_recv_kbps || 0,
            total: (d.network_sent_kbps || 0) + (d.network_recv_kbps || 0),
            last_seen: d.timestamp
        })).sort((a: any, b: any) => b.total - a.total);
    }, [devices]);

    const columns = [
        { title: 'Hostname', dataIndex: 'hostname', key: 'hostname' },
        { title: 'IP', dataIndex: 'ip', key: 'ip' },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            render: (s: string) => <Tag color={s === 'Online' ? 'green' : s === 'Quarantined' ? 'red' : 'default'}>{s}</Tag>
        },
        { title: 'Net Sent (KB/s)', dataIndex: 'net_sent', key: 'net_sent' },
        { title: 'Net Recv (KB/s)', dataIndex: 'net_recv', key: 'net_recv' },
        { title: 'Total (KB/s)', dataIndex: 'total', key: 'total' },
        {
            title: 'Last Seen',
            dataIndex: 'last_seen',
            key: 'last_seen',
            render: (ts: string) => ts ? new Date(ts).toLocaleString() : '—'
        }
    ];

    return (
        <MainLayout>
            <Space direction="vertical" style={{ width: '100%' }} size="large">
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <Title level={2} style={{ margin: 0, textShadow: '0 0 10px rgba(88, 166, 255, 0.3)' }}>
                        <GlobalOutlined style={{ marginRight: 12, color: '#58a6ff' }} />
                        Network Overview
                    </Title>
                    <Text style={{ color: '#8b949e' }}>Top talkers and live throughput by asset.</Text>
                </div>
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <Table
                        dataSource={tableData}
                        columns={columns}
                        rowKey="hostname"
                        loading={loading}
                    />
                </div>
            </Space>
        </MainLayout>
    );
}
