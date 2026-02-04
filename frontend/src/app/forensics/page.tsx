'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { Table, Tag, Card, Button, Modal, Space, Typography, Select, Form, message, Timeline } from 'antd';
import { FileProtectOutlined, EyeOutlined, DownloadOutlined, PlusCircleOutlined } from '@ant-design/icons';

const { Title, Text } = Typography;
const { Option } = Select;

export default function ForensicsPage() {
    const [evidence, setEvidence] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedEvidence, setSelectedEvidence] = useState<any>(null);
    const [isLinkModalVisible, setIsLinkModalVisible] = useState(false);
    const [evidenceToLink, setEvidenceToLink] = useState<any>(null);
    const [cases, setCases] = useState<any[]>([]);
    const [caseLoading, setCaseLoading] = useState(false);
    const [form] = Form.useForm();
    const [messageApi, contextHolder] = message.useMessage();

    const fetchEvidence = async () => {
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            setEvidence([
                { id: '1', file_name: 'memory_dump.raw', type: 'memory', file_hash_sha256: 'abc123mockhash', hostname: 'workstation-5', uploaded_at: new Date().toISOString(), size_bytes: 500000000 },
                { id: '2', file_name: 'auth.log', type: 'log', file_hash_sha256: 'def456mockhash', hostname: 'server-db', uploaded_at: new Date().toISOString(), size_bytes: 2000 },
                { id: '3', file_name: 'registry_hives.zip', type: 'disk', file_hash_sha256: '789xyzmock', hostname: 'workstation-2', uploaded_at: new Date().toISOString(), size_bytes: 15000000 }
            ]);
            setLoading(false);
            return;
        }

        try {
            const res = await fetch('http://localhost:8000/api/v1/forensics/evidence'); // Fixed URL to match SIEM pattern
            if (res.ok) {
                const json = await res.json();
                setEvidence(json);
            }
        } catch (e) {
            console.error("Failed to fetch evidence", e);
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

        const token = localStorage.getItem('token');
        try {
            const res = await fetch('http://localhost:8000/api/v1/cases', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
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
        fetchEvidence();
        const interval = setInterval(fetchEvidence, 5000); // Poll every 5s
        return () => clearInterval(interval);
    }, []);

    const openLinkModal = (record: any) => {
        setEvidenceToLink(record);
        setIsLinkModalVisible(true);
        fetchCases();
    };

    const handleLinkEvidence = async (values: any) => {
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            messageApi.success('[DEMO] Evidence linked to case successfully (Simulated)');
            setIsLinkModalVisible(false);
            form.resetFields();
            return;
        }

        const token = localStorage.getItem('token');
        try {
            const res = await fetch(`http://localhost:8000/api/v1/cases/${values.case_id}/evidence/${evidenceToLink.id}`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (res.ok) {
                messageApi.success('Evidence linked to case successfully');
                setIsLinkModalVisible(false);
                form.resetFields();
            } else {
                messageApi.error('Failed to link evidence');
            }
        } catch (e) {
            messageApi.error('Error linking evidence');
        }
    };

    const handleDownload = async (record: any) => {
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            messageApi.success('[DEMO] Download logged in Chain of Custody (Simulated)');
            return;
        }

        const token = localStorage.getItem('token');
        try {
            const res = await fetch(`http://localhost:8000/api/v1/forensics/evidence/${record.id}/download`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const blob = await res.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = record.file_name;
                document.body.appendChild(a);
                a.click();
                a.remove();
                messageApi.success("Download started and logged in Chain of Custody");
                fetchEvidence(); // Refresh to show new log entry
            } else {
                messageApi.error("Download failed");
            }
        } catch (e) {
            messageApi.error("Download error");
        }
    };

    const columns = [
        {
            title: 'Evidence ID',
            dataIndex: 'id',
            key: 'id',
            render: (text: string) => <Text copyable ellipsis style={{ maxWidth: 100 }}>{text}</Text>
        },
        {
            title: 'Hostname',
            dataIndex: 'hostname',
            key: 'hostname',
        },
        {
            title: 'Type',
            dataIndex: 'type',
            key: 'type',
            render: (type: string) => (
                <Tag color={type === 'process_list' ? 'blue' : 'green'}>{type ? type.toUpperCase() : 'UNKNOWN'}</Tag>
            )
        },
        {
            title: 'Size / Items',
            key: 'size',
            render: (text: any, record: any) => record.content ? Array.isArray(record.content) ? `${record.content.length} Items` : `${record.size_bytes || 0} bytes` : '0'
        },
        {
            title: 'Timestamp',
            dataIndex: 'timestamp',
            key: 'timestamp',
            render: (ts: string) => ts ? new Date(ts).toLocaleString() : '-'
        },
        {
            title: 'Actions',
            key: 'actions',
            render: (_: any, record: any) => (
                <Space>
                    <Button icon={<EyeOutlined />} size="small" onClick={() => setSelectedEvidence(record)}>View</Button>
                    <Button icon={<PlusCircleOutlined />} size="small" onClick={() => openLinkModal(record)}>Add to Case</Button>
                    <Button icon={<DownloadOutlined />} size="small" onClick={() => handleDownload(record)}>Export</Button>
                </Space>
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
                            <FileProtectOutlined style={{ marginRight: 12, color: '#58a6ff' }} />
                            Digital Evidence Locker
                        </Title>
                        <Text style={{ color: '#8b949e', marginTop: 4, display: 'block' }}>
                            Secure chain-of-custody storage for acquired artifacts.
                        </Text>
                    </div>
                </div>

                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', minHeight: '600px' }}>
                    <Table
                        dataSource={evidence}
                        columns={columns}
                        rowKey="id"
                        loading={loading}
                        pagination={{ pageSize: 12 }}
                    />
                </div>
            </Space>

            <Modal
                title={<span style={{ color: '#f0f6fc' }}>Evidence Details: {selectedEvidence?.type}</span>}
                open={!!selectedEvidence}
                onCancel={() => setSelectedEvidence(null)}
                footer={null}
                width={900}
                styles={{
                    body: {
                        background: 'rgba(22, 27, 34, 0.95)',
                        backdropFilter: 'blur(20px)',
                        border: '1px solid #30363d'
                    },
                    header: {
                        background: 'rgba(22, 27, 34, 0.95)',
                        borderBottom: '1px solid #30363d'
                    },
                    mask: {
                        backdropFilter: 'blur(4px)'
                    }
                }}
                closeIcon={<span style={{ color: '#8b949e' }}>✕</span>}
            >
                <div style={{ marginTop: 20 }}>
                    <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                        <Tag color="blue">{selectedEvidence?.hostname}</Tag>
                        <Text style={{ color: '#8b949e' }}>{selectedEvidence?.timestamp && new Date(selectedEvidence.timestamp).toLocaleString()}</Text>
                    </div>
                    <div style={{
                        maxHeight: '40vh',
                        overflow: 'auto',
                        background: '#0d1117',
                        padding: '16px',
                        borderRadius: '8px',
                        border: '1px solid #30363d',
                        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                        marginBottom: 16
                    }}>
                        <pre style={{ color: '#e6edf3', fontSize: 13, margin: 0 }}>
                            {selectedEvidence && JSON.stringify(selectedEvidence.content, null, 2)}
                        </pre>
                    </div>

                    <Title level={5} style={{ color: '#f0f6fc' }}>Chain of Custody</Title>
                    <div style={{ maxHeight: '20vh', overflow: 'auto', marginBottom: 16 }}>
                        <Timeline mode="left">
                            {selectedEvidence?.chain_of_custody_log?.map((log: any, idx: number) => (
                                <Timeline.Item key={idx} color="green">
                                    <Text type="secondary" style={{ fontSize: 12 }}>{new Date(log.timestamp).toLocaleString()}</Text>
                                    <br />
                                    <Text strong style={{ color: '#f0f6fc' }}>{log.action}</Text> - <Text style={{ color: '#8b949e' }}>{log.by}</Text>
                                </Timeline.Item>
                            ))}
                        </Timeline>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16, gap: 12 }}>
                        <Button onClick={() => setSelectedEvidence(null)}>Close</Button>
                        <Button type="primary" icon={<DownloadOutlined />} onClick={() => handleDownload(selectedEvidence)}>Download Artifact</Button>
                    </div>
                </div>
            </Modal>

            <Modal
                title="Add Evidence to Case"
                open={isLinkModalVisible}
                onCancel={() => setIsLinkModalVisible(false)}
                footer={null}
            >
                <Form form={form} layout="vertical" onFinish={handleLinkEvidence}>
                    <Form.Item label="Select Case" name="case_id" rules={[{ required: true, message: 'Please select a case' }]}>
                        <Select placeholder="Choose an active case" loading={caseLoading}>
                            {cases.map(c => (
                                <Option key={c.id} value={c.id}>{c.title} ({c.status})</Option>
                            ))}
                        </Select>
                    </Form.Item>
                    <Form.Item style={{ textAlign: 'right', marginTop: 20 }}>
                        <Button onClick={() => setIsLinkModalVisible(false)} style={{ marginRight: 8 }}>
                            Cancel
                        </Button>
                        <Button type="primary" htmlType="submit">
                            Link Evidence
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>
        </MainLayout>
    );
}
