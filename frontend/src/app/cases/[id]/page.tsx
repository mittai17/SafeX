
'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Typography, Row, Col, Card, Tag, Timeline, List, Button, message, Space, Tabs, Descriptions, Divider, Modal, Form, Input, Select } from 'antd';
import {
    ClockCircleOutlined,
    CheckCircleOutlined,
    AlertOutlined,
    FileTextOutlined,
    SafetyCertificateOutlined,
    UserOutlined,
    EditOutlined
} from '@ant-design/icons';
import { useParams, useRouter } from 'next/navigation';
import { apiFetch, getToken } from '@/lib/api';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

export default function CaseDetail() {
    const { id } = useParams();
    const router = useRouter();
    const [caseData, setCaseData] = useState<any>(null);
    const [timeline, setTimeline] = useState<any[]>([]);
    const [alerts, setAlerts] = useState<any[]>([]);
    const [evidence, setEvidence] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [aiReport, setAiReport] = useState<any>(null);
    const [aiLoading, setAiLoading] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [isEditModalVisible, setIsEditModalVisible] = useState(false);
    const [form] = Form.useForm();

    const fetchData = async () => {
        if (localStorage.getItem('demoMode') === 'true') {
            setCaseData({
                id,
                title: 'Suspicious RDP Activity',
                description: 'Repeated RDP login failures detected on Finance Server',
                status: 'Open',
                severity: 'High',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                assigned_to: 'Analyst'
            });
            setTimeline([
                { action: 'CREATED', timestamp: new Date().toISOString(), details: 'Case created by Demo User' }
            ]);
            setAlerts([
                { rule_name: 'Unauthorized Access', severity: 'Critical', created_at: new Date().toISOString() }
            ]);
            setEvidence([
                {
                    file_name: 'memory_dump.raw',
                    file_hash_sha256: 'abc123mockhash',
                    hostname: 'workstation-5',
                    uploaded_at: new Date().toISOString(),
                    evidence_type: 'memory',
                    chain_of_custody_log: [
                        { action: 'COLLECTED', by: 'Agent:workstation-5', timestamp: new Date().toISOString() },
                        { action: 'UPLOADED', by: 'API', timestamp: new Date().toISOString() }
                    ]
                }
            ]);
            setLoading(false);
            return;
        }

        const token = getToken();
        if (!token) return;

        try {
            // Fetch Case
            const res = await apiFetch(`/api/v1/cases/${id}`, { auth: true });
            if (res.ok) setCaseData(await res.json());

            // Fetch Timeline
            const timeRes = await apiFetch(`/api/v1/cases/${id}/timeline`, { auth: true });
            if (timeRes.ok) setTimeline(await timeRes.json());

            // Fetch Alerts
            const alertRes = await apiFetch(`/api/v1/cases/${id}/alerts`, { auth: true });
            if (alertRes.ok) setAlerts(await alertRes.json());

            // Fetch Evidence
            const evRes = await apiFetch(`/api/v1/cases/${id}/evidence`, { auth: true });
            if (evRes.ok) setEvidence(await evRes.json());

        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (id) {
            fetchData();
            fetchAiReport();
        }
    }, [id]);

    const fetchAiReport = async () => {
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            setAiReport({
                summary: 'Indicators suggest credential abuse followed by lateral movement attempts.',
                root_cause: 'Likely brute force against exposed RDP services.',
                recommendations: [
                    'Reset impacted credentials and enable MFA.',
                    'Disable or restrict RDP access.',
                    'Hunt for lateral movement artifacts.'
                ]
            });
            return;
        }
        const token = getToken();
        if (!token) return;
        setAiLoading(true);
        setAiError(null);
        try {
            const res = await apiFetch(`/api/v1/cases/${id}/ai-report`, { auth: true });
            if (res.ok) {
                const json = await res.json();
                setAiReport(json);
                if (json.error) setAiError(json.error);
            } else {
                setAiError('AI report unavailable');
            }
        } catch (e) {
            setAiError('AI report error');
        } finally {
            setAiLoading(false);
        }
    };

    const closeCase = async () => {
        if (localStorage.getItem('demoMode') === 'true') {
            message.success('[DEMO] Case closed (Simulated)');
            setCaseData({ ...caseData, status: 'Closed' });
            return;
        }

        const token = getToken();
        try {
            const res = await apiFetch(`/api/v1/cases/${id}`, {
                method: 'PATCH',
                auth: true,
                json: { status: 'Closed' }
            });
            if (res.ok) {
                message.success('Case closed');
                fetchData();
            } else {
                message.error('Failed to close case');
            }
        } catch (e) {
            message.error('Error closing case');
        }
    };

    const handleUpdate = async (values: any) => {
        if (localStorage.getItem('demoMode') === 'true') {
            message.success('[DEMO] Case updated (Simulated)');
            setCaseData({ ...caseData, ...values });
            setIsEditModalVisible(false);
            return;
        }

        const token = getToken();
        try {
            const res = await apiFetch(`/api/v1/cases/${id}`, {
                method: 'PATCH',
                auth: true,
                json: values
            });
            if (res.ok) {
                message.success('Case updated successfully');
                setIsEditModalVisible(false);
                fetchData();
            } else {
                message.error('Failed to update case');
            }
        } catch (e) {
            message.error('Error updating case');
        }
    };

    const openEditModal = () => {
        form.setFieldsValue({
            title: caseData.title,
            description: caseData.description,
            severity: caseData.severity,
            status: caseData.status
        });
        setIsEditModalVisible(true);
    };

    if (loading) return <MainLayout><div>Loading...</div></MainLayout>;
    if (!caseData) return <MainLayout><div>Case not found</div></MainLayout>;

    const timelineItems = timeline.map(t => ({
        color: t.action === 'CREATED' ? 'green' : 'blue',
        children: (
            <>
                <Text strong>{t.action}</Text> - <Text type="secondary">{new Date(t.timestamp).toLocaleString()}</Text>
                <br />
                <Text>{t.details}</Text>
            </>
        )
    }));

    const ChainOfCustodyView = ({ item }: { item: any }) => (
        <Card size="small" style={{ background: 'rgba(255,255,255,0.05)', marginTop: 8 }}>
            <Descriptions size="small" column={1}>
                <Descriptions.Item label="SHA-256 Hash">
                    <Text code copyable>{item.file_hash_sha256}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Collected From">{item.hostname || 'Unknown'}</Descriptions.Item>
                <Descriptions.Item label="Collected At">{new Date(item.uploaded_at).toLocaleString()}</Descriptions.Item>
                <Descriptions.Item label="Source">Agent Acquisition</Descriptions.Item>
            </Descriptions>
            {item.chain_of_custody_log && item.chain_of_custody_log.length > 0 && (
                <>
                    <Divider style={{ margin: '12px 0', borderColor: '#30363d' }} />
                    <Text strong style={{ fontSize: 12, marginBottom: 8, display: 'block', color: '#8b949e' }}>Audit Trail</Text>
                    <Timeline mode="left" style={{ marginTop: 8 }}>
                        {item.chain_of_custody_log.map((log: any, idx: number) => (
                            <Timeline.Item key={idx} color="green" style={{ paddingBottom: 10 }}>
                                <Text type="secondary" style={{ fontSize: 11 }}>{new Date(log.timestamp).toLocaleString()}</Text>
                                <br />
                                <Text style={{ fontSize: 12, color: '#f0f6fc' }}>{log.action}</Text> <Text type="secondary" style={{ fontSize: 12 }}>by {log.by}</Text>
                            </Timeline.Item>
                        ))}
                    </Timeline>
                </>
            )}
        </Card>
    );

    return (
        <MainLayout>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
                <div>
                    <Space align="center">
                        <Title level={2} style={{ margin: 0, color: '#f0f6fc' }}>{caseData.title}</Title>
                        <Button type="text" icon={<EditOutlined style={{ color: '#58a6ff' }} />} onClick={openEditModal} />
                        <Tag color={caseData.status === 'Open' ? 'blue' : 'gray'}>{caseData.status}</Tag>
                        <Tag color={caseData.severity === 'Critical' ? 'red' : 'gold'}>{caseData.severity}</Tag>
                    </Space>
                    <Paragraph style={{ color: '#8b949e', marginTop: 8 }}>{caseData.description}</Paragraph>
                    <Text type="secondary">Case ID: {caseData.id}</Text>
                </div>
                {caseData.status === 'Open' && (
                    <Button type="primary" danger onClick={closeCase}>Close Case</Button>
                )}
            </div>

            <Row gutter={[24, 24]}>
                <Col span={16}>
                    <Card className="glass-panel" title={<span style={{ color: 'white' }}>Investigation Data</span>}>
                        <Tabs defaultActiveKey="1" items={[
                            {
                                key: '1',
                                label: 'Timeline',
                                children: <Timeline items={timelineItems} mode="left" style={{ marginTop: 20 }} />
                            },
                            {
                                key: '2',
                                label: 'Linked Alerts',
                                children: (
                                    <List
                                        dataSource={alerts}
                                        renderItem={item => (
                                            <List.Item>
                                                <List.Item.Meta
                                                    avatar={<AlertOutlined style={{ color: '#f5222d' }} />}
                                                    title={item.rule_name}
                                                    description={`${item.severity} - ${new Date(item.created_at).toLocaleString()}`}
                                                />
                                            </List.Item>
                                        )}
                                    />
                                )
                            },
                            {
                                key: '3',
                                label: 'Evidence',
                                children: (
                                    <List
                                        dataSource={evidence}
                                        renderItem={item => (
                                            <List.Item>
                                                <div style={{ width: '100%' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                                        <Space>
                                                            <SafetyCertificateOutlined style={{ color: '#52c41a' }} />
                                                            <Text strong style={{ color: '#f0f6fc' }}>{item.file_name}</Text>
                                                        </Space>
                                                        <Tag color="purple">{item.evidence_type}</Tag>
                                                    </div>
                                                    <ChainOfCustodyView item={item} />
                                                </div>
                                            </List.Item>
                                        )}
                                    />
                                )
                            },
                            {
                                key: '4',
                                label: 'AI Report',
                                children: (
                                    <div>
                                        <Title level={4} style={{ color: '#f0f6fc' }}>AI Case Summary</Title>
                                        {aiError && <Text style={{ color: '#faad14' }}>{aiError}</Text>}
                                        <Paragraph style={{ color: '#8b949e' }}>
                                            {aiReport?.summary || (aiLoading ? 'Generating report...' : 'No AI report yet.')}
                                        </Paragraph>
                                        <Divider style={{ borderColor: '#30363d' }} />
                                        <Title level={5} style={{ color: '#f0f6fc' }}>Root Cause</Title>
                                        <Paragraph style={{ color: '#8b949e' }}>
                                            {aiReport?.root_cause || 'Root cause not available.'}
                                        </Paragraph>
                                        <Divider style={{ borderColor: '#30363d' }} />
                                        <Title level={5} style={{ color: '#f0f6fc' }}>Recommendations</Title>
                                        <List
                                            dataSource={aiReport?.recommendations || []}
                                            locale={{ emptyText: 'No recommendations.' }}
                                            renderItem={(item, idx) => (
                                                <List.Item>
                                                    <Tag color="blue">R{idx + 1}</Tag>
                                                    <Text style={{ color: '#f0f6fc' }}>{item}</Text>
                                                </List.Item>
                                            )}
                                        />
                                        <Button type="primary" onClick={fetchAiReport} loading={aiLoading}>
                                            Generate AI Report
                                        </Button>
                                    </div>
                                )
                            }
                        ]} />
                    </Card>
                </Col>
                <Col span={8}>
                    <Card className="glass-panel" title={<span style={{ color: 'white' }}>Details</span>}>
                        <Descriptions column={1} layout="vertical">
                            <Descriptions.Item label="Created At">
                                {new Date(caseData.created_at).toLocaleString()}
                            </Descriptions.Item>
                            <Descriptions.Item label="Updated At">
                                {new Date(caseData.updated_at).toLocaleString()}
                            </Descriptions.Item>
                            <Descriptions.Item label="Assigned To">
                                <Space>
                                    <UserOutlined />
                                    {caseData.assigned_to || 'Unassigned'}
                                </Space>
                            </Descriptions.Item>
                        </Descriptions>
                        <Divider style={{ borderColor: '#30363d' }} />
                        <Title level={5} style={{ color: '#f0f6fc' }}>Quick Actions</Title>
                        <Space direction="vertical" style={{ width: '100%' }}>
                            <Button block onClick={fetchAiReport} loading={aiLoading}>Generate AI Report</Button>
                            <Button block>Export Evidence</Button>
                        </Space>
                    </Card>
                </Col>
            </Row>

            <Modal
                title="Edit Case Details"
                open={isEditModalVisible}
                onCancel={() => setIsEditModalVisible(false)}
                footer={null}
            >
                <Form form={form} layout="vertical" onFinish={handleUpdate}>
                    <Form.Item name="title" label="Title" rules={[{ required: true }]}>
                        <Input />
                    </Form.Item>
                    <Form.Item name="description" label="Description">
                        <Input.TextArea rows={4} />
                    </Form.Item>
                    <Form.Item name="severity" label="Severity">
                        <Select>
                            <Option value="Low">Low</Option>
                            <Option value="Medium">Medium</Option>
                            <Option value="High">High</Option>
                            <Option value="Critical">Critical</Option>
                        </Select>
                    </Form.Item>
                    <Form.Item name="status" label="Status">
                        <Select>
                            <Option value="Open">Open</Option>
                            <Option value="Investigation">Investigation</Option>
                            <Option value="Closed">Closed</Option>
                        </Select>
                    </Form.Item>
                    <Form.Item style={{ textAlign: 'right' }}>
                        <Button onClick={() => setIsEditModalVisible(false)} style={{ marginRight: 8 }}>
                            Cancel
                        </Button>
                        <Button type="primary" htmlType="submit">
                            Save Changes
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>
        </MainLayout>
    );
}
