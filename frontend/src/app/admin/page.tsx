'use client';

import React, { useEffect, useMemo, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Button, Modal, Space, Typography, Select, Form, message, Tabs, Input, Alert } from 'antd';
import { PlusOutlined, UserAddOutlined, ApartmentOutlined, SafetyCertificateOutlined, DownloadOutlined } from '@ant-design/icons';
import { apiFetch } from '@/lib/api';
import { exportCsv } from '@/lib/exportCsv';

const { Title, Text } = Typography;
const { Option } = Select;

export default function AdminPage() {
    const [tenants, setTenants] = useState<any[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [auditLoading, setAuditLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [auditError, setAuditError] = useState<string | null>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [lastUpdated, setLastUpdated] = useState<string | null>(null);
    const [tenantQuery, setTenantQuery] = useState('');
    const [userQuery, setUserQuery] = useState('');
    const [auditQuery, setAuditQuery] = useState('');
    const [isTenantModalOpen, setIsTenantModalOpen] = useState(false);
    const [isUserModalOpen, setIsUserModalOpen] = useState(false);
    const [formTenant] = Form.useForm();
    const [formUser] = Form.useForm();
    const [messageApi, contextHolder] = message.useMessage();

    const fetchCurrentUser = async () => {
        try {
            const res = await apiFetch('/api/v1/auth/me', { auth: true });
            if (res.ok) {
                setCurrentUser(await res.json());
            }
        } catch (e) {
            console.error(e);
        }
    };

    const fetchTenants = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiFetch('/api/v1/admin/tenants', { auth: true });
            if (res.ok) {
                setTenants(await res.json());
            } else {
                if (res.status === 403) {
                    setError('Access denied: Admin only');
                } else {
                    setError('Failed to load tenants');
                }
            }
        } catch (e) {
            console.error(e);
            setError('Failed to load tenants');
        } finally {
            setLoading(false);
            setLastUpdated(new Date().toISOString());
        }
    };

    const fetchUsers = async () => {
        try {
            const res = await apiFetch('/api/v1/admin/users', { auth: true });
            if (res.ok) {
                setUsers(await res.json());
            } else if (res.status === 403) {
                setError('Access denied: Admin only');
            }
        } catch (e) {
            console.error(e);
            setError('Failed to load users');
        }
    };

    const fetchAuditLogs = async () => {
        setAuditLoading(true);
        setAuditError(null);
        try {
            const res = await apiFetch('/api/v1/audit/logs?limit=200', { auth: true });
            if (res.ok) {
                setAuditLogs(await res.json());
            } else if (res.status === 403) {
                setAuditError('Access denied: Admin only');
            } else {
                setAuditError('Failed to load audit logs');
            }
        } catch (e) {
            console.error(e);
            setAuditError('Failed to load audit logs');
        } finally {
            setAuditLoading(false);
        }
    };

    useEffect(() => {
        fetchCurrentUser();
        fetchTenants();
        fetchUsers();
        fetchAuditLogs();
    }, []);

    const isAdmin = (currentUser?.role || '').toLowerCase() === 'admin';

    const handleCreateTenant = async (values: any) => {
        try {
            const res = await apiFetch('/api/v1/admin/tenants', {
                method: 'POST',
                auth: true,
                json: values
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
        try {
            const res = await apiFetch('/api/v1/admin/users', {
                method: 'POST',
                auth: true,
                json: values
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
        { title: 'Role', dataIndex: 'role', key: 'role', render: (r: string) => {
            const role = (r || '').toLowerCase();
            const color = role === 'admin' ? 'red' : role === 'analyst' ? 'blue' : 'default';
            return <Tag color={color}>{(role || 'viewer').toUpperCase()}</Tag>;
        }},
        {
            title: 'Tenant', dataIndex: 'tenant_id', key: 'tenant_id', render: (tid: string) => {
                const t = tenants.find(x => x.id === tid);
                return t ? <Tag>{t.name}</Tag> : <Text type="secondary">{tid}</Text>
            }
        }
    ];

    const auditColumns = [
        { title: 'Action', dataIndex: 'action', key: 'action' },
        { title: 'Resource', dataIndex: 'resource_type', key: 'resource_type' },
        { title: 'Resource ID', dataIndex: 'resource_id', key: 'resource_id' },
        { title: 'Details', dataIndex: 'details', key: 'details' },
        { title: 'User', dataIndex: 'user_id', key: 'user_id' },
        {
            title: 'Timestamp',
            dataIndex: 'created_at',
            key: 'created_at',
            render: (t: string) => t ? new Date(t).toLocaleString() : 'N/A'
        }
    ];

    const filteredTenants = useMemo(() => {
        const q = tenantQuery.trim().toLowerCase();
        if (!q) return tenants;
        return tenants.filter((t) => `${t.name || ''} ${t.id || ''}`.toLowerCase().includes(q));
    }, [tenants, tenantQuery]);

    const filteredUsers = useMemo(() => {
        const q = userQuery.trim().toLowerCase();
        if (!q) return users;
        return users.filter((u) => `${u.email || ''} ${u.full_name || ''} ${u.role || ''}`.toLowerCase().includes(q));
    }, [users, userQuery]);

    const filteredAudit = useMemo(() => {
        const q = auditQuery.trim().toLowerCase();
        if (!q) return auditLogs;
        return auditLogs.filter((log) =>
            `${log.action || ''} ${log.resource_type || ''} ${log.details || ''} ${log.resource_id || ''}`.toLowerCase().includes(q)
        );
    }, [auditLogs, auditQuery]);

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
                        <Text style={{ color: '#8b949e', marginTop: 4, display: 'block', fontSize: 12 }}>
                            Last updated: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : 'N/A'}
                        </Text>
                    </div>
                </div>

                {!isAdmin && (
                    <Alert
                        type="warning"
                        showIcon
                        message="Limited access"
                        description="You do not have admin privileges. Data may be hidden or actions disabled."
                    />
                )}
                {error && (
                    <Alert
                        type="warning"
                        showIcon
                        message="Admin data unavailable"
                        description={error}
                    />
                )}

                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', minHeight: '600px' }}>
                    <Tabs defaultActiveKey="1" items={[
                        {
                            key: '1',
                            label: <span><ApartmentOutlined /> Tenants</span>,
                            children: (
                                <>
                                    <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                                        <Space>
                                            <Input.Search
                                                placeholder="Search tenants"
                                                allowClear
                                                value={tenantQuery}
                                                onChange={(e) => setTenantQuery(e.target.value)}
                                                style={{ width: 240 }}
                                            />
                                            <Button
                                                icon={<DownloadOutlined />}
                                                onClick={() => exportCsv('tenants', filteredTenants, [
                                                    { key: 'id', label: 'id' },
                                                    { key: 'name', label: 'name' },
                                                    { key: 'created_at', label: 'created_at' }
                                                ])}
                                            >
                                                Export CSV
                                            </Button>
                                        </Space>
                                        <Button type="primary" icon={<PlusOutlined />} disabled={!isAdmin} onClick={() => setIsTenantModalOpen(true)}>New Tenant</Button>
                                    </div>
                                    <Table dataSource={filteredTenants} columns={tenantColumns} rowKey="id" loading={loading} locale={{ emptyText: loading ? 'Loading tenants...' : 'No tenants found.' }} />
                                </>
                            )
                        },
                        {
                            key: '2',
                            label: <span><UserAddOutlined /> Users</span>,
                            children: (
                                <>
                                    <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                                        <Space>
                                            <Input.Search
                                                placeholder="Search users"
                                                allowClear
                                                value={userQuery}
                                                onChange={(e) => setUserQuery(e.target.value)}
                                                style={{ width: 240 }}
                                            />
                                            <Button
                                                icon={<DownloadOutlined />}
                                                onClick={() => exportCsv('users', filteredUsers, [
                                                    { key: 'id', label: 'id' },
                                                    { key: 'email', label: 'email' },
                                                    { key: 'role', label: 'role' },
                                                    { key: 'tenant_id', label: 'tenant_id' }
                                                ])}
                                            >
                                                Export CSV
                                            </Button>
                                        </Space>
                                        <Button type="primary" icon={<PlusOutlined />} disabled={!isAdmin} onClick={() => setIsUserModalOpen(true)}>New User</Button>
                                    </div>
                                    <Table dataSource={filteredUsers} columns={userColumns} rowKey="id" loading={loading} locale={{ emptyText: loading ? 'Loading users...' : 'No users found.' }} />
                                </>
                            )
                        },
                        {
                            key: '3',
                            label: <span><SafetyCertificateOutlined /> Audit Logs</span>,
                            children: (
                                <>
                                    {auditError && (
                                        <Alert type="warning" showIcon message="Audit logs unavailable" description={auditError} style={{ marginBottom: 12 }} />
                                    )}
                                    <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                                        <Space>
                                            <Input.Search
                                                placeholder="Search audit logs"
                                                allowClear
                                                value={auditQuery}
                                                onChange={(e) => setAuditQuery(e.target.value)}
                                                style={{ width: 240 }}
                                            />
                                            <Button
                                                icon={<DownloadOutlined />}
                                                onClick={() => exportCsv('audit_logs', filteredAudit, [
                                                    { key: 'action', label: 'action' },
                                                    { key: 'resource_type', label: 'resource_type' },
                                                    { key: 'resource_id', label: 'resource_id' },
                                                    { key: 'details', label: 'details' },
                                                    { key: 'user_id', label: 'user_id' },
                                                    { key: 'created_at', label: 'created_at' }
                                                ])}
                                            >
                                                Export CSV
                                            </Button>
                                        </Space>
                                        <Button onClick={fetchAuditLogs}>Refresh</Button>
                                    </div>
                                    <Table dataSource={filteredAudit} columns={auditColumns} rowKey="id" loading={auditLoading} locale={{ emptyText: auditLoading ? 'Loading audit logs...' : 'No audit logs found.' }} />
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
