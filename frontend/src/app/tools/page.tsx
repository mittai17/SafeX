'use client';

import React, { useEffect, useMemo, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { apiFetch } from '@/lib/api';
import {
    Button,
    Card,
    Collapse,
    Form,
    Input,
    Modal,
    Row,
    Col,
    Select,
    Space,
    Statistic,
    Switch,
    Table,
    Tag,
    Tabs,
    Typography,
    message
} from 'antd';
import { ReloadOutlined, LinkOutlined, StarFilled, PlayCircleOutlined, PlusOutlined, ThunderboltOutlined } from '@ant-design/icons';

const { Title, Text } = Typography;

type ToolItem = {
    name: string;
    url?: string | null;
    description?: string;
    starred?: boolean;
};

type ToolSection = {
    name: string;
    items: ToolItem[];
    subsections: { name: string; items: ToolItem[] }[];
};

export default function ToolsPage() {
    const [tools, setTools] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState<string>('All');
    const [onlyStarred, setOnlyStarred] = useState(false);
    const [messageApi, contextHolder] = message.useMessage();

    const [hunts, setHunts] = useState<any[]>([]);
    const [huntRuns, setHuntRuns] = useState<any[]>([]);
    const [detections, setDetections] = useState<any[]>([]);
    const [detectionMatches, setDetectionMatches] = useState<any[]>([]);
    const [playbooks, setPlaybooks] = useState<any[]>([]);
    const [playbookRuns, setPlaybookRuns] = useState<any[]>([]);
    const [networkIntel, setNetworkIntel] = useState<any>(null);

    const [huntModalOpen, setHuntModalOpen] = useState(false);
    const [detectModalOpen, setDetectModalOpen] = useState(false);
    const [playbookModalOpen, setPlaybookModalOpen] = useState(false);
    const [playbookRunModalOpen, setPlaybookRunModalOpen] = useState(false);
    const [activePlaybookId, setActivePlaybookId] = useState<string | null>(null);

    const [huntForm] = Form.useForm();
    const [detectForm] = Form.useForm();
    const [playbookForm] = Form.useForm();
    const [playbookRunForm] = Form.useForm();

    const isDemo = typeof window !== 'undefined' && localStorage.getItem('demoMode') === 'true';

    const fetchTools = async (refresh = false) => {
        setLoading(true);
        try {
            const res = await apiFetch(`/api/v1/tools/forensics${refresh ? '?refresh=true' : ''}`, { auth: true });
            if (!res.ok) {
                messageApi.error('Failed to load tools library');
                return;
            }
            const json = await res.json();
            setTools(json);
        } catch (e) {
            messageApi.error('Error loading tools library');
        } finally {
            setLoading(false);
        }
    };

    const fetchHunts = async () => {
        if (isDemo) {
            setHunts([
                { id: 'h1', name: 'Suspicious PowerShell', query: 'powershell -enc', mitre_tags: ['T1059'], enabled: true },
                { id: 'h2', name: 'Credential Dump', query: 'lsass', mitre_tags: ['T1003'], enabled: true }
            ]);
            setHuntRuns([
                { id: 'hr1', hunt_id: 'h1', status: 'completed', matches: 3, started_at: new Date().toISOString() }
            ]);
            return;
        }
        try {
            const [res, runs] = await Promise.all([
                apiFetch('/api/v1/hunts', { auth: true }),
                apiFetch('/api/v1/hunts/runs', { auth: true })
            ]);
            if (res.ok) setHunts(await res.json());
            if (runs.ok) setHuntRuns(await runs.json());
        } catch (e) {
            console.error(e);
        }
    };

    const fetchDetections = async () => {
        if (isDemo) {
            setDetections([
                { id: 'd1', name: 'RDP Brute Force', severity: 'High', query: 'Failed password', enabled: true, mitre_tags: ['T1110'] },
                { id: 'd2', name: 'Suspicious DNS', severity: 'Medium', query: 'dns tunneling', enabled: true, mitre_tags: ['T1071'] }
            ]);
            setDetectionMatches([
                { id: 'm1', rule_id: 'd1', matched_at: new Date().toISOString() },
                { id: 'm2', rule_id: 'd1', matched_at: new Date().toISOString() }
            ]);
            return;
        }
        try {
            const [res, matches] = await Promise.all([
                apiFetch('/api/v1/detections/rules', { auth: true }),
                apiFetch('/api/v1/detections/matches', { auth: true })
            ]);
            if (res.ok) setDetections(await res.json());
            if (matches.ok) setDetectionMatches(await matches.json());
        } catch (e) {
            console.error(e);
        }
    };

    const fetchPlaybooks = async () => {
        if (isDemo) {
            setPlaybooks([
                { id: 'p1', name: 'Isolate Host', steps: [{ action: 'quarantine' }], enabled: true },
                { id: 'p2', name: 'Collect Forensics', steps: [{ action: 'collect_evidence' }], enabled: true }
            ]);
            setPlaybookRuns([
                { id: 'pr1', playbook_id: 'p1', status: 'completed', started_at: new Date().toISOString() }
            ]);
            return;
        }
        try {
            const [res, runs] = await Promise.all([
                apiFetch('/api/v1/playbooks', { auth: true }),
                apiFetch('/api/v1/playbooks/runs', { auth: true })
            ]);
            if (res.ok) setPlaybooks(await res.json());
            if (runs.ok) setPlaybookRuns(await runs.json());
        } catch (e) {
            console.error(e);
        }
    };

    const fetchNetworkIntel = async () => {
        if (isDemo) {
            setNetworkIntel({
                total_snapshots: 14,
                total_connections: 221,
                top_remote_ips: [{ ip: '44.212.120.10', count: 25 }, { ip: '13.251.4.112', count: 18 }],
                top_remote_ports: [{ port: 443, count: 80 }, { port: 22, count: 20 }],
                suspicious_ports: [{ port: 4444, count: 6 }],
                beacons: [{ ip: '13.251.4.112', count: 7 }],
                assets: [{ hostname: 'workstation-07', connections: 64 }]
            });
            return;
        }
        try {
            const res = await apiFetch('/api/v1/network/intel', { auth: true });
            if (res.ok) setNetworkIntel(await res.json());
        } catch (e) {
            console.error(e);
        }
    };

    const refreshAll = async () => {
        await Promise.all([
            fetchTools(),
            fetchHunts(),
            fetchDetections(),
            fetchPlaybooks(),
            fetchNetworkIntel()
        ]);
    };

    useEffect(() => {
        refreshAll();
    }, []);

    const categories: ToolSection[] = tools?.categories || [];

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        const matches = (item: ToolItem) => {
            const hay = `${item.name} ${item.description || ''}`.toLowerCase();
            if (onlyStarred && !item.starred) return false;
            if (!q) return true;
            return hay.includes(q);
        };

        return categories
            .filter(c => category === 'All' || c.name === category)
            .map(c => {
                const items = c.items.filter(matches);
                const subsections = c.subsections
                    .map(s => ({ ...s, items: s.items.filter(matches) }))
                    .filter(s => s.items.length > 0);
                return { ...c, items, subsections };
            })
            .filter(c => c.items.length > 0 || c.subsections.length > 0);
    }, [categories, query, category, onlyStarred]);

    const renderCard = (item: ToolItem) => (
        <div
            key={`${item.name}-${item.url || 'nolink'}`}
            className="glass-panel"
            style={{ padding: 14, borderRadius: 12, height: '100%' }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Text strong style={{ color: '#f0f6fc' }}>{item.name}</Text>
                {item.starred && <StarFilled style={{ color: '#faad14', fontSize: 12 }} />}
            </div>
            {item.description && (
                <div style={{ color: '#8b949e', fontSize: 12, marginBottom: 8 }}>{item.description}</div>
            )}
            <Space>
                {item.url ? (
                    <Button
                        size="small"
                        icon={<LinkOutlined />}
                        onClick={() => window.open(item.url || '', '_blank', 'noopener,noreferrer')}
                    >
                        Open
                    </Button>
                ) : (
                    <Tag color="default">No Link</Tag>
                )}
                {item.starred && <Tag color="gold">Featured</Tag>}
            </Space>
        </div>
    );

    const huntColumns = [
        { title: 'Name', dataIndex: 'name', key: 'name' },
        { title: 'Query', dataIndex: 'query', key: 'query' },
        {
            title: 'MITRE',
            dataIndex: 'mitre_tags',
            key: 'mitre_tags',
            render: (tags: string[]) => (tags || []).map((t) => <Tag key={t}>{t}</Tag>)
        },
        {
            title: 'Last Run',
            key: 'last',
            render: (_: any, record: any) => {
                const run = huntRuns.find(r => r.hunt_id === record.id);
                return run ? `${run.status} (${run.matches})` : '—';
            }
        },
        {
            title: 'Action',
            key: 'action',
            render: (_: any, record: any) => (
                <Button size="small" icon={<PlayCircleOutlined />} onClick={async () => {
                    if (isDemo) {
                        messageApi.success('[DEMO] Hunt executed');
                        return;
                    }
                    const res = await apiFetch(`/api/v1/hunts/${record.id}/run`, { method: 'POST', auth: true });
                    if (res.ok) {
                        messageApi.success('Hunt executed');
                        fetchHuntRuns();
                    } else {
                        messageApi.error('Failed to run hunt');
                    }
                }}>
                    Run
                </Button>
            )
        }
    ];

    const fetchHuntRuns = async () => {
        if (isDemo) return;
        const runs = await apiFetch('/api/v1/hunts/runs', { auth: true });
        if (runs.ok) setHuntRuns(await runs.json());
    };

    const detectionColumns = [
        { title: 'Name', dataIndex: 'name', key: 'name' },
        { title: 'Query', dataIndex: 'query', key: 'query' },
        {
            title: 'Severity',
            dataIndex: 'severity',
            key: 'severity',
            render: (sev: string) => <Tag color={sev === 'High' ? 'red' : sev === 'Medium' ? 'gold' : 'blue'}>{sev}</Tag>
        },
        {
            title: 'Matches',
            key: 'matches',
            render: (_: any, record: any) => detectionMatches.filter(m => m.rule_id === record.id).length
        },
        {
            title: 'Action',
            key: 'action',
            render: (_: any, record: any) => (
                <Button size="small" icon={<ThunderboltOutlined />} onClick={async () => {
                    if (isDemo) {
                        messageApi.success('[DEMO] Rule executed');
                        return;
                    }
                    const res = await apiFetch(`/api/v1/detections/rules/${record.id}/run`, { method: 'POST', auth: true });
                    if (res.ok) {
                        messageApi.success('Rule executed');
                        fetchDetections();
                    } else {
                        messageApi.error('Failed to run rule');
                    }
                }}>
                    Run
                </Button>
            )
        }
    ];

    const playbookColumns = [
        { title: 'Name', dataIndex: 'name', key: 'name' },
        {
            title: 'Steps',
            key: 'steps',
            render: (_: any, record: any) => (record.steps || []).length
        },
        {
            title: 'Last Run',
            key: 'last',
            render: (_: any, record: any) => {
                const run = playbookRuns.find(r => r.playbook_id === record.id);
                return run ? run.status : '—';
            }
        },
        {
            title: 'Action',
            key: 'action',
            render: (_: any, record: any) => (
                <Button size="small" icon={<PlayCircleOutlined />} onClick={() => {
                    setActivePlaybookId(record.id);
                    setPlaybookRunModalOpen(true);
                }}>
                    Run
                </Button>
            )
        }
    ];

    const handleCreateHunt = async (values: any) => {
        const tags = values.mitre_tags ? values.mitre_tags.split(',').map((t: string) => t.trim()).filter(Boolean) : [];
        if (isDemo) {
            messageApi.success('[DEMO] Hunt created');
            setHunts([...hunts, { ...values, id: `demo-${Date.now()}`, mitre_tags: tags }]);
            setHuntModalOpen(false);
            huntForm.resetFields();
            return;
        }
        const res = await apiFetch('/api/v1/hunts', {
            method: 'POST',
            auth: true,
            json: { ...values, mitre_tags: tags }
        });
        if (res.ok) {
            messageApi.success('Hunt created');
            setHuntModalOpen(false);
            huntForm.resetFields();
            fetchHunts();
        } else {
            messageApi.error('Failed to create hunt');
        }
    };

    const handleCreateDetection = async (values: any) => {
        const tags = values.mitre_tags ? values.mitre_tags.split(',').map((t: string) => t.trim()).filter(Boolean) : [];
        if (isDemo) {
            messageApi.success('[DEMO] Detection created');
            setDetections([...detections, { ...values, id: `demo-${Date.now()}`, mitre_tags: tags }]);
            setDetectModalOpen(false);
            detectForm.resetFields();
            return;
        }
        const res = await apiFetch('/api/v1/detections/rules', {
            method: 'POST',
            auth: true,
            json: { ...values, mitre_tags: tags }
        });
        if (res.ok) {
            messageApi.success('Detection rule created');
            setDetectModalOpen(false);
            detectForm.resetFields();
            fetchDetections();
        } else {
            messageApi.error('Failed to create rule');
        }
    };

    const handleCreatePlaybook = async (values: any) => {
        const lines = (values.steps || '').split('\n').map((l: string) => l.trim()).filter(Boolean);
        const steps = lines.length > 0
            ? lines.map((line: string) => {
                const lower = line.toLowerCase();
                let action = 'note';
                if (lower.includes('quarantine') || lower.includes('isolate')) action = 'quarantine';
                else if (lower.includes('collect')) action = 'collect_evidence';
                else if (lower.includes('notify')) action = 'notify';
                return { action, description: line };
            })
            : undefined;
        if (isDemo) {
            messageApi.success('[DEMO] Playbook created');
            setPlaybooks([...playbooks, { ...values, id: `demo-${Date.now()}`, steps: steps || [] }]);
            setPlaybookModalOpen(false);
            playbookForm.resetFields();
            return;
        }
        const res = await apiFetch('/api/v1/playbooks', {
            method: 'POST',
            auth: true,
            json: { name: values.name, description: values.description, steps }
        });
        if (res.ok) {
            messageApi.success('Playbook created');
            setPlaybookModalOpen(false);
            playbookForm.resetFields();
            fetchPlaybooks();
        } else {
            messageApi.error('Failed to create playbook');
        }
    };

    const handleRunPlaybook = async (values: any) => {
        if (!activePlaybookId) return;
        if (isDemo) {
            messageApi.success('[DEMO] Playbook executed');
            setPlaybookRunModalOpen(false);
            playbookRunForm.resetFields();
            return;
        }
        const res = await apiFetch(`/api/v1/playbooks/${activePlaybookId}/run`, {
            method: 'POST',
            auth: true,
            json: { target_asset_id: values.target_asset_id || null }
        });
        if (res.ok) {
            messageApi.success('Playbook executed');
            setPlaybookRunModalOpen(false);
            playbookRunForm.resetFields();
            fetchPlaybooks();
        } else {
            messageApi.error('Failed to execute playbook');
        }
    };

    const libraryTab = (
        <>
            <div className="glass-panel" style={{ padding: 24, borderRadius: 16, marginBottom: 24 }}>
                <Title level={2} style={{ margin: 0, color: '#f0f6fc' }}>Forensics Tool Library</Title>
                <Text style={{ color: '#8b949e' }}>
                    Curated collection of IR, DFIR, memory, and incident tooling — synced from ForensicsTools.
                </Text>
                <div style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                    <Input.Search
                        placeholder="Search tools, keywords, descriptions..."
                        onChange={(e) => setQuery(e.target.value)}
                        style={{ width: 320 }}
                        allowClear
                    />
                    <Select
                        value={category}
                        onChange={(value) => setCategory(value)}
                        style={{ width: 240 }}
                        options={[{ label: 'All Categories', value: 'All' }].concat(
                            categories.map(c => ({ label: c.name, value: c.name }))
                        )}
                    />
                    <Space>
                        <Switch checked={onlyStarred} onChange={setOnlyStarred} />
                        <Text style={{ color: '#8b949e' }}>Featured only</Text>
                    </Space>
                    <Button icon={<ReloadOutlined />} loading={loading} onClick={() => fetchTools(true)}>
                        Refresh
                    </Button>
                </div>
                {tools?.counts && (
                    <div style={{ marginTop: 12 }}>
                        <Tag color="blue">{tools.counts.categories} categories</Tag>
                        <Tag color="green">{tools.counts.tools} tools</Tag>
                        {tools.source && <Tag color="purple">Source: {tools.source}</Tag>}
                    </div>
                )}
            </div>

            <Collapse
                accordion
                bordered={false}
                items={filtered.map((section) => ({
                    key: section.name,
                    label: <Text style={{ color: '#f0f6fc' }}>{section.name}</Text>,
                    children: (
                        <Space direction="vertical" style={{ width: '100%' }} size="large">
                            {section.items.length > 0 && (
                                <Row gutter={[12, 12]}>
                                    {section.items.map((item) => (
                                        <Col xs={24} md={12} lg={8} key={`${section.name}-${item.name}`}>
                                            {renderCard(item)}
                                        </Col>
                                    ))}
                                </Row>
                            )}
                            {section.subsections.map((sub) => (
                                <div key={`${section.name}-${sub.name}`}>
                                    <Title level={5} style={{ color: '#f0f6fc' }}>{sub.name}</Title>
                                    <Row gutter={[12, 12]}>
                                        {sub.items.map((item) => (
                                            <Col xs={24} md={12} lg={8} key={`${sub.name}-${item.name}`}>
                                                {renderCard(item)}
                                            </Col>
                                        ))}
                                    </Row>
                                </div>
                            ))}
                        </Space>
                    )
                }))}
            />
        </>
    );

    const huntingTab = (
        <div className="glass-panel" style={{ padding: 24, borderRadius: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <Title level={3} style={{ margin: 0, color: '#f0f6fc' }}>Threat Hunting</Title>
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setHuntModalOpen(true)}>New Hunt</Button>
            </div>
            <Table dataSource={hunts} columns={huntColumns} rowKey="id" pagination={false} />
        </div>
    );

    const detectionsTab = (
        <div className="glass-panel" style={{ padding: 24, borderRadius: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <Title level={3} style={{ margin: 0, color: '#f0f6fc' }}>Detection Engineering</Title>
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setDetectModalOpen(true)}>New Rule</Button>
            </div>
            <Table dataSource={detections} columns={detectionColumns} rowKey="id" pagination={false} />
        </div>
    );

    const playbooksTab = (
        <div className="glass-panel" style={{ padding: 24, borderRadius: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <Title level={3} style={{ margin: 0, color: '#f0f6fc' }}>Incident Response Playbooks</Title>
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setPlaybookModalOpen(true)}>New Playbook</Button>
            </div>
            <Table dataSource={playbooks} columns={playbookColumns} rowKey="id" pagination={false} />
        </div>
    );

    const networkTab = (
        <div className="glass-panel" style={{ padding: 24, borderRadius: 16 }}>
            <Title level={3} style={{ marginBottom: 16, color: '#f0f6fc' }}>Network Intelligence</Title>
            <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                <Col xs={24} md={8}>
                    <Card className="glass-panel">
                        <Statistic title="Snapshots" value={networkIntel?.total_snapshots || 0} />
                    </Card>
                </Col>
                <Col xs={24} md={8}>
                    <Card className="glass-panel">
                        <Statistic title="Connections" value={networkIntel?.total_connections || 0} />
                    </Card>
                </Col>
                <Col xs={24} md={8}>
                    <Card className="glass-panel">
                        <Statistic title="Beacons" value={networkIntel?.beacons?.length || 0} />
                    </Card>
                </Col>
            </Row>
            <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                    <Table
                        size="small"
                        dataSource={networkIntel?.top_remote_ips || []}
                        columns={[
                            { title: 'Remote IP', dataIndex: 'ip', key: 'ip' },
                            { title: 'Count', dataIndex: 'count', key: 'count' }
                        ]}
                        rowKey="ip"
                        pagination={false}
                    />
                </Col>
                <Col xs={24} md={12}>
                    <Table
                        size="small"
                        dataSource={networkIntel?.suspicious_ports || []}
                        columns={[
                            { title: 'Suspicious Port', dataIndex: 'port', key: 'port' },
                            { title: 'Hits', dataIndex: 'count', key: 'count' }
                        ]}
                        rowKey="port"
                        pagination={false}
                    />
                </Col>
            </Row>
        </div>
    );

    return (
        <MainLayout>
            {contextHolder}
            <Tabs
                defaultActiveKey="library"
                items={[
                    { key: 'library', label: 'Tool Library', children: libraryTab },
                    { key: 'hunts', label: 'Threat Hunting', children: huntingTab },
                    { key: 'detections', label: 'Detections', children: detectionsTab },
                    { key: 'playbooks', label: 'Playbooks', children: playbooksTab },
                    { key: 'network', label: 'Network Intel', children: networkTab }
                ]}
            />

            <Modal title="Create Hunt" open={huntModalOpen} onCancel={() => setHuntModalOpen(false)} footer={null}>
                <Form form={huntForm} layout="vertical" onFinish={handleCreateHunt}>
                    <Form.Item name="name" label="Name" rules={[{ required: true }]}>
                        <Input placeholder="Suspicious PowerShell" />
                    </Form.Item>
                    <Form.Item name="query" label="Query" rules={[{ required: true }]}>
                        <Input placeholder="powershell -enc" />
                    </Form.Item>
                    <Form.Item name="description" label="Description">
                        <Input.TextArea rows={3} />
                    </Form.Item>
                    <Form.Item name="mitre_tags" label="MITRE Tags (comma separated)">
                        <Input placeholder="T1059, T1105" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" block>Create Hunt</Button>
                </Form>
            </Modal>

            <Modal title="Create Detection Rule" open={detectModalOpen} onCancel={() => setDetectModalOpen(false)} footer={null}>
                <Form form={detectForm} layout="vertical" onFinish={handleCreateDetection}>
                    <Form.Item name="name" label="Name" rules={[{ required: true }]}>
                        <Input placeholder="RDP Brute Force" />
                    </Form.Item>
                    <Form.Item name="query" label="Query" rules={[{ required: true }]}>
                        <Input placeholder="Failed password" />
                    </Form.Item>
                    <Form.Item name="severity" label="Severity" initialValue="Medium">
                        <Select
                            options={[
                                { label: 'Low', value: 'Low' },
                                { label: 'Medium', value: 'Medium' },
                                { label: 'High', value: 'High' },
                                { label: 'Critical', value: 'Critical' }
                            ]}
                        />
                    </Form.Item>
                    <Form.Item name="mitre_tags" label="MITRE Tags (comma separated)">
                        <Input placeholder="T1110" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" block>Create Rule</Button>
                </Form>
            </Modal>

            <Modal title="Create Playbook" open={playbookModalOpen} onCancel={() => setPlaybookModalOpen(false)} footer={null}>
                <Form form={playbookForm} layout="vertical" onFinish={handleCreatePlaybook}>
                    <Form.Item name="name" label="Name" rules={[{ required: true }]}>
                        <Input placeholder="Isolate Host + Notify" />
                    </Form.Item>
                    <Form.Item name="description" label="Description">
                        <Input.TextArea rows={3} />
                    </Form.Item>
                    <Form.Item name="steps" label="Steps (one per line)">
                        <Input.TextArea rows={4} placeholder="Quarantine host\nCollect forensics snapshot\nNotify lead analyst" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" block>Create Playbook</Button>
                </Form>
            </Modal>

            <Modal title="Run Playbook" open={playbookRunModalOpen} onCancel={() => setPlaybookRunModalOpen(false)} footer={null}>
                <Form form={playbookRunForm} layout="vertical" onFinish={handleRunPlaybook}>
                    <Form.Item name="target_asset_id" label="Target Asset ID (optional)">
                        <Input placeholder="Asset UUID if quarantining" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" block>Run Playbook</Button>
                </Form>
            </Modal>
        </MainLayout>
    );
}
