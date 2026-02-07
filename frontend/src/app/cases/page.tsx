
'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Button, Modal, Form, Input, Tag, message, Typography, Select, Space, Alert } from 'antd';
import { PlusOutlined, FolderOpenOutlined, DownloadOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { exportCsv } from '@/lib/exportCsv';

const { Title } = Typography;
const { Option } = Select;

export default function CasesPage() {
    const [cases, setCases] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [form] = Form.useForm();
    const router = useRouter();

    const fetchCases = async () => {
        setLoading(true);
        try {
            const res = await apiFetch('/api/v1/cases', { auth: true });
            if (res.ok) {
                setCases(await res.json());
            } else {
                setError('Failed to load cases');
            }
        } catch (e) {
            console.error(e);
            setError('Failed to load cases');
        } finally {
            setLoading(false);
            setLastUpdated(new Date().toISOString());
        }
    };

    useEffect(() => {
        fetchCases();
        apiFetch('/api/v1/auth/me', { auth: true }).then(async (res) => {
            if (res.ok) setCurrentUser(await res.json());
        }).catch(() => {});
    }, []);

    const handleCreate = async (values: any) => {
        if (!canWrite) {
            message.error('Not authorized to create cases');
            return;
        }
        try {
            const res = await apiFetch('/api/v1/cases', {
                method: 'POST',
                auth: true,
                json: values
            });

            if (res.ok) {
                message.success('Case created successfully');
                setIsModalVisible(false);
                form.resetFields();
                fetchCases();
            } else {
                message.error('Failed to create case');
            }
        } catch (e) {
            message.error('Error creating case');
        }
    };

    const columns = [
        {
            title: 'Title',
            dataIndex: 'title',
            key: 'title',
            render: (text: string, record: any) => (
                <a onClick={() => router.push(`/cases/${record.id}`)} style={{ fontWeight: 600, color: '#58a6ff' }}>
                    {text}
                </a>
            )
        },
        {
            title: 'Severity',
            dataIndex: 'severity',
            key: 'severity',
            render: (text: string) => {
                let color = 'green';
                if (text === 'Critical') color = 'red';
                if (text === 'High') color = 'orange';
                if (text === 'Medium') color = 'gold';
                return <Tag color={color}>{text}</Tag>;
            }
        },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            render: (text: string) => (
                <Tag color={text === 'Open' ? 'blue' : 'default'}>{text}</Tag>
            )
        },
        {
            title: 'Created At',
            dataIndex: 'created_at',
            key: 'created_at',
            render: (date: string) => new Date(date).toLocaleDateString()
        },
        {
            title: 'Action',
            key: 'action',
            render: (_: any, record: any) => (
                <Button size="small" onClick={() => router.push(`/cases/${record.id}`)}>
                    View Details
                </Button>
            )
        }
    ];

    const filteredCases = cases.filter((c) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        const hay = `${c.title || ''} ${c.description || ''}`.toLowerCase();
        return hay.includes(q);
    });

    const canWrite = (currentUser?.role || '').toLowerCase() !== 'viewer';

    return (
        <MainLayout>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                <Title level={2} style={{ margin: 0, color: '#f0f6fc' }}>
                    <FolderOpenOutlined style={{ marginRight: 12 }} />
                    Case Management
                </Title>
                <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setIsModalVisible(true)}
                    disabled={!canWrite}
                    style={{ background: '#238636', border: 'none' }}
                >
                    New Case
                </Button>
            </div>
            {error && (
                <Alert type="warning" showIcon message="Cases unavailable" description={error} style={{ marginBottom: 16 }} />
            )}
            {!loading && !error && filteredCases.length === 0 && (
                <Alert type="info" showIcon message="No cases yet" description="Cases will appear when created or when alerts are linked." style={{ marginBottom: 16 }} />
            )}
            <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }}>
                <Space direction="vertical" size={0}>
                    <span>Last updated: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : 'N/A'}</span>
                </Space>
                <Space>
                    <Input.Search
                        placeholder="Search cases"
                        allowClear
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        style={{ width: 240 }}
                    />
                    <Button
                        icon={<DownloadOutlined />}
                        onClick={() => exportCsv('cases', filteredCases, [
                            { key: 'id', label: 'id' },
                            { key: 'title', label: 'title' },
                            { key: 'severity', label: 'severity' },
                            { key: 'status', label: 'status' },
                            { key: 'created_at', label: 'created_at' }
                        ])}
                    >
                        Export CSV
                    </Button>
                </Space>
            </Space>

            <Table
                columns={columns}
                dataSource={filteredCases}
                rowKey="id"
                loading={loading}
                className="glass-table"
                pagination={{ pageSize: 10 }}
                locale={{ emptyText: loading ? 'Loading cases...' : 'No cases found.' }}
            />

            <Modal
                title="Create New Case"
                open={isModalVisible}
                onCancel={() => setIsModalVisible(false)}
                footer={null}
            >
                <Form form={form} layout="vertical" onFinish={handleCreate}>
                    <Form.Item name="title" label="Title" rules={[{ required: true }]}>
                        <Input />
                    </Form.Item>
                    <Form.Item name="description" label="Description" rules={[{ required: true }]}>
                        <Input.TextArea rows={4} />
                    </Form.Item>
                    <Form.Item name="severity" label="Severity" initialValue="Medium">
                        <Select>
                            <Option value="Low">Low</Option>
                            <Option value="Medium">Medium</Option>
                            <Option value="High">High</Option>
                            <Option value="Critical">Critical</Option>
                        </Select>
                    </Form.Item>
                    <Form.Item style={{ textAlign: 'right' }}>
                        <Button onClick={() => setIsModalVisible(false)} style={{ marginRight: 8 }}>
                            Cancel
                        </Button>
                        <Button type="primary" htmlType="submit">
                            Create Case
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>
        </MainLayout>
    );
}
