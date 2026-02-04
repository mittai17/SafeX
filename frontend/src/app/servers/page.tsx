'use client';

import React, { useEffect, useMemo, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Typography, Space } from 'antd';
import { HddOutlined } from '@ant-design/icons';
import { apiFetch } from '@/lib/api';

const { Title, Text } = Typography;

export default function ServersPage() {
    const [devices, setDevices] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchServers = async () => {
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
        fetchServers();
    }, []);

    const servers = useMemo(() => {
        const list = devices.filter((d: any) => {
            const hostname = (d.hostname || '').toLowerCase();
            const os = (d.os?.name || '').toLowerCase();
            return hostname.includes('server') || os.includes('linux');
        });
        return (list.length > 0 ? list : devices).map((d: any) => ({
            hostname: d.hostname,
            status: d.status,
            cpu: d.cpu_percent,
            memory: d.memory_percent,
            risk: d.risk_score,
            last_seen: d.timestamp
        }));
    }, [devices]);

    const columns = [
        { title: 'Hostname', dataIndex: 'hostname', key: 'hostname' },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            render: (s: string) => <Tag color={s === 'Online' ? 'green' : s === 'Quarantined' ? 'red' : 'default'}>{s}</Tag>
        },
        { title: 'CPU %', dataIndex: 'cpu', key: 'cpu' },
        { title: 'Memory %', dataIndex: 'memory', key: 'memory' },
        { title: 'Risk', dataIndex: 'risk', key: 'risk' },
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
                        <HddOutlined style={{ marginRight: 12, color: '#58a6ff' }} />
                        Server Fleet
                    </Title>
                    <Text style={{ color: '#8b949e' }}>Operational view of server-class assets.</Text>
                </div>
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <Table
                        dataSource={servers}
                        columns={columns}
                        rowKey="hostname"
                        loading={loading}
                    />
                </div>
            </Space>
        </MainLayout>
    );
}
