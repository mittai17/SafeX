
'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Typography, Button, Space, Modal, Select, message, Form } from 'antd';
import { SafetyCertificateOutlined, ReloadOutlined, PlusCircleOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken } from '@/lib/api';

const { Title, Text } = Typography;
const { Option } = Select;

export default function SiemPage() {
    const [alerts, setAlerts] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [selectedAlert, setSelectedAlert] = useState<any>(null);
    const [cases, setCases] = useState<any[]>([]);
    const [caseLoading, setCaseLoading] = useState(false);
    const [form] = Form.useForm();
    const [messageApi, contextHolder] = message.useMessage();
    const router = useRouter();

    const fetchAlerts = async () => {
        setLoading(true);
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            setAlerts([
                { id: '1', rule_name: 'Unauthorized Access', severity: 'Critical', description: 'Failed login attempts from external IP', created_at: new Date().toISOString() },
                { id: '2', rule_name: 'Malware Detected', severity: 'High', description: 'Signature match for Ransomware.A', created_at: new Date(Date.now() - 3600000).toISOString() },
                { id: '3', rule_name: 'Port Scan', severity: 'Medium', description: 'Internal port scan detected', created_at: new Date(Date.now() - 7200000).toISOString() },
            ]);
            setLoading(false);
            return;
        }

        const token = getToken();
        if (!token) {
            router.push('/login');
            setLoading(false);
            return;
        }
        try {
            const res = await apiFetch('/api/v1/siem/alerts', { auth: true });
            if (res.ok) {
                const json = await res.json();
                setAlerts(json);
            } else if (res.status === 401) {
                router.push('/login');
            }
        } catch (e) {
            console.error("Failed to fetch alerts", e);
        } finally {
            setLoading(false);
        }
    };

    const fetchCases = async () => {
        setCaseLoading(true);
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            setCases([
                { id: '101', title: 'Suspicious RDP Activity', status: 'Open' },
                { id: '102', title: 'Malware Outbreak', status: 'Investigation' }
            ]);
            setCaseLoading(false);
            return;
        }

        const token = getToken();
        try {
            const res = await apiFetch('/api/v1/cases', { auth: true });
            if (res.ok) {
                setCases(await res.json());
            }
        } catch (e) {
            console.error("Failed to fetch cases", e);
        } finally {
            setCaseLoading(false);
        }
    };

    useEffect(() => {
        fetchAlerts();
    }, []);

    const openCaseModal = (record: any) => {
        setSelectedAlert(record);
        setIsModalVisible(true);
        fetchCases();
    };

    const handleAddToCase = async (values: any) => {
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            messageApi.success('[DEMO] Alert linked to case (Simulated)');
            setIsModalVisible(false);
            form.resetFields();
            return;
        }

        const token = getToken();
        try {
            const res = await apiFetch(`/api/v1/cases/${values.case_id}/alerts/${selectedAlert.id}`, {
                method: 'POST',
                auth: true
            });

            if (res.ok) {
                messageApi.success('Alert linked to case successfully');
                setIsModalVisible(false);
                form.resetFields();
            } else {
                messageApi.error('Failed to link alert');
            }
        } catch (e) {
            messageApi.error('Error linking alert');
        }
    };

    const columns = [
        {
            title: 'Severity',
            dataIndex: 'severity',
            key: 'severity',
            render: (sev: string) => {
                let color = 'blue';
                if (sev === 'Critical') color = 'red';
                if (sev === 'High') color = 'orange';
                if (sev === 'Medium') color = 'gold';
                return <Tag color={color}>{sev}</Tag>;
            }
        },
        {
            title: 'Rule Name',
            dataIndex: 'rule_name',
            key: 'rule_name',
            render: (text: string) => <Text strong>{text}</Text>
        },
        {
            title: 'Description',
            dataIndex: 'description',
            key: 'description',
        },
        {
            title: 'Time',
            dataIndex: 'created_at',
            key: 'created_at',
            render: (ts: string) => new Date(ts).toLocaleString()
        },
        {
            title: 'Action',
            key: 'action',
            render: (_: any, record: any) => (
                <Button
                    size="small"
                    icon={<PlusCircleOutlined />}
                    onClick={() => openCaseModal(record)}
                    disabled={!!record.case_id} // Disable if already linked? Or allow re-linking? Let's assume re-linking is OK, or we can check case_id presence.
                >
                    Add to Case
                </Button>
            )
        }
    ];

    return (
        <MainLayout>
            {contextHolder}
            <Space direction="vertical" style={{ width: '100%' }} size="large">
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Title level={2} style={{ margin: 0, textShadow: '0 0 10px rgba(88, 166, 255, 0.3)' }}>
                            <SafetyCertificateOutlined style={{ marginRight: 12, color: '#f5222d' }} />
                            SIEM & Alerting
                        </Title>
                        <Text style={{ color: '#8b949e', marginTop: 4, display: 'block' }}>
                            Real-time security events and rule violations.
                        </Text>
                    </div>
                    <Button icon={<ReloadOutlined />} onClick={fetchAlerts}>Refresh</Button>
                </div>

                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', minHeight: '600px' }}>
                    <Table
                        dataSource={alerts}
                        columns={columns}
                        rowKey="id"
                        loading={loading}
                    />
                </div>
            </Space>

            <Modal
                title="Add Alert to Case"
                open={isModalVisible}
                onCancel={() => setIsModalVisible(false)}
                footer={null}
            >
                <Form form={form} layout="vertical" onFinish={handleAddToCase}>
                    <Form.Item label="Select Case" name="case_id" rules={[{ required: true, message: 'Please select a case' }]}>
                        <Select placeholder="Choose an active case" loading={caseLoading}>
                            {cases.map(c => (
                                <Option key={c.id} value={c.id}>{c.title} ({c.status})</Option>
                            ))}
                        </Select>
                    </Form.Item>
                    <Form.Item style={{ textAlign: 'right', marginTop: 20 }}>
                        <Button onClick={() => setIsModalVisible(false)} style={{ marginRight: 8 }}>
                            Cancel
                        </Button>
                        <Button type="primary" htmlType="submit">
                            Link Alert
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>
        </MainLayout>
    );
}
