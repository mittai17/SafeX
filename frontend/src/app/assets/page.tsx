
'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Typography, Space, Button } from 'antd';
import { DesktopOutlined } from '@ant-design/icons';

const { Title } = Typography;

export default function AssetsPage() {
    const [assets, setAssets] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchAssets = async () => {
            try {
                const res = await fetch('http://localhost:8000/api/v1/assets/');
                if (res.ok) {
                    const json = await res.json();
                    setAssets(json);
                }
            } catch (e) {
                console.error(e);
            } finally {
                setLoading(false);
            }
        };
        fetchAssets();
    }, []);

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
                    <Title level={2} style={{ margin: 0, textShadow: '0 0 10px rgba(88, 166, 255, 0.3)' }}>
                        <DesktopOutlined style={{ marginRight: 12, color: '#58a6ff' }} />
                        Asset Inventory
                    </Title>
                </div>
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px' }}>
                    <Table
                        dataSource={assets}
                        columns={columns}
                        rowKey="id"
                        loading={loading}
                    />
                </div>
            </Space>
        </MainLayout>
    );
}
