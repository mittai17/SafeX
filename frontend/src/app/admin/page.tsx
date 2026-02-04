'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Button, Modal, Space, Typography, Select, Form, message, Tabs, Input } from 'antd';
import { PlusOutlined, UserAddOutlined, ApartmentOutlined, SafetyCertificateOutlined } from '@ant-design/icons';

const { Title, Text } = Typography;
const { Option } = Select;

export default function AdminPage() {
    const [tenants, setTenants] = useState<any[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [isTenantModalOpen, setIsTenantModalOpen] = useState(false);
    const [isUserModalOpen, setIsUserModalOpen] = useState(false);
    const [formTenant] = Form.useForm();
    const [formUser] = Form.useForm();
    const [messageApi, contextHolder] = message.useMessage();

    const fetchTenants = async () => {
        setLoading(true);
        if (localStorage.getItem('demoMode') === 'true') {
            setTenants([
                { id: 't1', name: 'Acme Corp', created_at: new Date().toISOString() },
                { id: 't2', name: 'Globex Inc', created_at: new Date().toISOString() },
                { id: 't3', name: 'Soylent Corp', created_at: new Date().toISOString() },
            ]);
            setLoading(false);
            return;
        }

        const token = localStorage.getItem('token');
        try {
            const res = await fetch('http://localhost:8000/api/v1/admin/tenants', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                setTenants(await res.json());
            } else {
                if (res.status === 403) messageApi.error("Access Denied: Admin only");
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const fetchUsers = async () => {
        if (localStorage.getItem('demoMode') === 'true') {
            setUsers([
                { id: 'u1', email: 'admin@cyberguard.local', role: 'admin', tenant_id: 't1', full_name: 'Admin User' },
                { id: 'u2', email: 'analyst@acme.com', role: 'analyst', tenant_id: 't1', full_name: 'Alice Analyst' },
                { id: 'u3', email: 'manager@globex.com', role: 'viewer', tenant_id: 't2', full_name: 'Bob Manager' },
            ]);
            return;
        }

        const token = localStorage.getItem('token');
        try {
            const res = await fetch('http://localhost:8000/api/v1/admin/users', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                setUsers(await res.json());
            }
        } catch (e) {
            console.error(e);
        }
    };

    useEffect(() => {
        fetchTenants();
        fetchUsers();
    }, []);

    const handleCreateTenant = async (values: any) => {
        if (localStorage.getItem('demoMode') === 'true') {
            messageApi.success('[DEMO] Tenant created');
            setTenants([...tenants, { id: 'mock', name: values.name, created_at: new Date().toISOString() }]);
            setIsTenantModalOpen(false);
            formTenant.resetFields();
            return;
        }

        const token = localStorage.getItem('token');
        try {
            const res = await fetch('http://localhost:8000/api/v1/admin/tenants', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(values)
            });
            if (res.ok) {
                messageApi.success('Tenant created successfully');
                setIsTenantModalOpen(false);
                formTenant.resetFields();
                fetchTenants();
            } else {
                messageApi.error('Failed to create tenant');
            }
        } catch (e) {
            messageApi.error('Error creating tenant');
        }
    };

    const handleCreateUser = async (values: any) => {
        if (localStorage.getItem('demoMode') === 'true') {
            messageApi.success('[DEMO] User created');
            setUsers([...users, { ...values, id: 'mock', created_at: new Date().toISOString() }]);
            setIsUserModalOpen(false);
            formUser.resetFields();
            return;
        }

        const token = localStorage.getItem('token');
        try {
            const res = await fetch('http://localhost:8000/api/v1/admin/users', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(values)
            });
            if (res.ok) {
                messageApi.success('User created successfully');
                setIsUserModalOpen(false);
                formUser.resetFields();
                fetchUsers();
            } else {
                const err = await res.json();
                messageApi.error(err.detail || 'Failed to create user');
            }
        } catch (e) {
            messageApi.error('Error creating user');
        }
    };

    const tenantColumns = [
        { title: 'ID', dataIndex: 'id', key: 'id', render: (t: string) => <Text copyable ellipsis style={{ maxWidth: 100 }}>{t}</Text> },
        { title: 'Organization Name', dataIndex: 'name', key: 'name', render: (t: string) => <strong style={{ color: '#58a6ff' }}>{t}</strong> },
        { title: 'Created At', dataIndex: 'created_at', key: 'created_at', render: (t: string) => new Date(t).toLocaleDateString() },
        { title: 'Status', key: 'status', render: () => <Tag color="green">Active</Tag> }
    ];

    const userColumns = [
        { title: 'Full Name', dataIndex: 'full_name', key: 'full_name' },
        { title: 'Email', dataIndex: 'email', key: 'email' },
        { title: 'Role', dataIndex: 'role', key: 'role', render: (r: string) => <Tag color={r === 'admin' ? 'red' : r === 'analyst' ? 'blue' : 'default'}>{r.toUpperCase()}</Tag> },
        {
            title: 'Tenant', dataIndex: 'tenant_id', key: 'tenant_id', render: (tid: string) => {
                const t = tenants.find(x => x.id === tid);
                return t ? <Tag>{t.name}</Tag> : <Text type="secondary">{tid}</Text>
            }
        }
    ];

    return (
        <MainLayout>
            {contextHolder}
            <Space direction="vertical" style={{ width: '100%' }} size="large">
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Title level={2} style={{ margin: 0, textShadow: '0 0 10px rgba(88, 166, 255, 0.3)' }}>
                            <SafetyCertificateOutlined style={{ marginRight: 12, color: '#58a6ff' }} />
                            Administration
                        </Title>
                        <Text style={{ color: '#8b949e', marginTop: 4, display: 'block' }}>
                            Manage Tenants, Users, and Roles.
                        </Text>
                    </div>
                </div>

                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', minHeight: '600px' }}>
                    <Tabs defaultActiveKey="1" items={[
                        {
                            key: '1',
                            label: <span><ApartmentOutlined /> Tenants</span>,
                            children: (
                                <>
                                    <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
                                        <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsTenantModalOpen(true)}>New Tenant</Button>
                                    </div>
                                    <Table dataSource={tenants} columns={tenantColumns} rowKey="id" loading={loading} />
                                </>
                            )
                        },
                        {
                            key: '2',
                            label: <span><UserAddOutlined /> Users</span>,
                            children: (
                                <>
                                    <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
                                        <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsUserModalOpen(true)}>New User</Button>
                                    </div>
                                    <Table dataSource={users} columns={userColumns} rowKey="id" loading={loading} />
                                </>
                            )
                        }
                    ]} />
                </div>
            </Space>

            <Modal title="Create New Tenant" open={isTenantModalOpen} onCancel={() => setIsTenantModalOpen(false)} footer={null}>
                <Form form={formTenant} layout="vertical" onFinish={handleCreateTenant}>
                    <Form.Item name="name" label="Organization Name" rules={[{ required: true }]}>
                        <Input placeholder="e.g. Acme Corp" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" block>Create Tenant</Button>
                </Form>
            </Modal>

            <Modal title="Create New User" open={isUserModalOpen} onCancel={() => setIsUserModalOpen(false)} footer={null}>
                <Form form={formUser} layout="vertical" onFinish={handleCreateUser}>
                    <Form.Item name="full_name" label="Full Name" rules={[{ required: true }]}>
                        <Input placeholder="John Doe" />
                    </Form.Item>
                    <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}>
                        <Input placeholder="user@company.com" />
                    </Form.Item>
                    <Form.Item name="password" label="Password" rules={[{ required: true }]}>
                        <Input.Password placeholder="******" />
                    </Form.Item>
                    <Form.Item name="role" label="Role" initialValue="analyst">
                        <Select>
                            <Option value="admin">Admin</Option>
                            <Option value="analyst">Analyst</Option>
                            <Option value="viewer">Viewer</Option>
                        </Select>
                    </Form.Item>
                    <Form.Item name="tenant_id" label="Organization" rules={[{ required: true }]}>
                        <Select placeholder="Select Organization">
                            {tenants.map(t => (
                                <Option key={t.id} value={t.id}>{t.name}</Option>
                            ))}
                        </Select>
                    </Form.Item>
                    <Button type="primary" htmlType="submit" block>Provision User</Button>
                </Form>
            </Modal>
        </MainLayout>
    );
}
