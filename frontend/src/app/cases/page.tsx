
'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Button, Modal, Form, Input, Tag, message, Typography, Select } from 'antd';
import { PlusOutlined, FolderOpenOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';

const { Title } = Typography;
const { Option } = Select;

export default function CasesPage() {
    const [cases, setCases] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [form] = Form.useForm();
    const router = useRouter();

    const fetchCases = async () => {
        setLoading(true);
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            setCases([
                { id: '101', title: 'Suspicious RDP Activity', severity: 'High', status: 'Open', description: 'Repeated RDP login failures detected on Finance Server', created_at: new Date().toISOString(), assigned_to: 'Analyst' },
                { id: '102', title: 'Malware Outbreak', severity: 'Critical', status: 'Investigation', description: 'Ransomware.A signature detected on multiple endpoints', created_at: new Date(Date.now() - 86400000).toISOString(), assigned_to: 'Admin' },
                { id: '103', title: 'Policy Violation', severity: 'Low', status: 'Closed', description: 'Unapproved software installation', created_at: new Date(Date.now() - 172800000).toISOString(), assigned_to: 'Viewer' },
            ]);
            setLoading(false);
            return;
        }

        const token = localStorage.getItem('token');
        if (!token) {
            router.push('/login');
            return;
        }

        try {
            const res = await fetch('http://localhost:8000/api/v1/cases', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                setCases(await res.json());
            } else if (res.status === 401) {
                router.push('/login');
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCases();
    }, []);

    const handleCreate = async (values: any) => {
        const token = localStorage.getItem('token');
        try {
            const res = await fetch('http://localhost:8000/api/v1/cases', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(values)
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
                    style={{ background: '#238636', border: 'none' }}
                >
                    New Case
                </Button>
            </div>

            <Table
                columns={columns}
                dataSource={cases}
                rowKey="id"
                loading={loading}
                className="glass-table"
                pagination={{ pageSize: 10 }}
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
