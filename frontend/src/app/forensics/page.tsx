'use client';

import React, { useEffect, useMemo, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { apiFetch, getToken } from '@/lib/api';
import { Table, Tag, Button, Modal, Space, Typography, Select, Form, message, Timeline, Tabs, Progress, List, Divider, Input, Upload, Switch, Tooltip } from 'antd';
import { FileProtectOutlined, EyeOutlined, DownloadOutlined, PlusCircleOutlined } from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';

const { Title, Text } = Typography;
const { Option } = Select;

export default function ForensicsPage() {
    const [evidence, setEvidence] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [analysis, setAnalysis] = useState<any>(null);
    const [aiInsights, setAiInsights] = useState<any>(null);
    const [aiLoading, setAiLoading] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [selectedHost, setSelectedHost] = useState<string | undefined>(undefined);
    const [datasets, setDatasets] = useState<any[]>([]);
    const [datasetLoading, setDatasetLoading] = useState(false);
    const [datasetName, setDatasetName] = useState('');
    const [datasetSource, setDatasetSource] = useState('upload');
    const [datasetHost, setDatasetHost] = useState<string | undefined>(undefined);
    const [recordsText, setRecordsText] = useState('');
    const [rawRecords, setRawRecords] = useState<any[]>([]);
    const [lowercaseKeys, setLowercaseKeys] = useState(true);
    const [trimStrings, setTrimStrings] = useState(true);
    const [dropEmpty, setDropEmpty] = useState(true);
    const [dedupe, setDedupe] = useState(true);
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
            if (!selectedHost) setSelectedHost('workstation-5');
            if (!datasetHost) setDatasetHost('workstation-5');
            setLoading(false);
            return;
        }

        try {
            const res = await apiFetch('/api/v1/forensics/evidence', { auth: true });
            if (res.ok) {
                const json = await res.json();
                setEvidence(json);
                const hosts = Array.from(new Set(json.map((e: any) => e.hostname).filter(Boolean)));
                if (!selectedHost && hosts.length > 0) setSelectedHost(hosts[0]);
                if (!datasetHost && hosts.length > 0) setDatasetHost(hosts[0]);
            }
        } catch (e) {
            console.error("Failed to fetch evidence", e);
        } finally {
            setLoading(false);
        }
    };

    const fetchAnalysis = async (hostname?: string) => {
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            setAnalysis({
                risk_score: 74,
                anomalies: [
                    { title: 'Suspicious process observed', severity: 'High', details: 'powershell.exe spawned with encoded command' },
                    { title: 'Repeated authentication failures', severity: 'Medium', details: '12 failed login attempts in 5 minutes' }
                ],
                mitre: [
                    { tactic: 'Execution', technique_id: 'T1059', technique: 'Command and Scripting Interpreter' },
                    { tactic: 'Credential Access', technique_id: 'T1110', technique: 'Brute Force' }
                ],
                timeline: [
                    { timestamp: new Date().toISOString(), title: 'Repeated authentication failures', severity: 'Medium', details: 'Auth failures spiked', mitre: { technique_id: 'T1110' } },
                    { timestamp: new Date().toISOString(), title: 'Suspicious process observed', severity: 'High', details: 'Encoded PowerShell', mitre: { technique_id: 'T1059' } }
                ]
            });
            return;
        }

        try {
            const res = await apiFetch(`/api/v1/forensics/analysis${hostname ? `?hostname=${hostname}` : ''}`, { auth: true });
            if (res.ok) {
                setAnalysis(await res.json());
            }
        } catch (e) {
            console.error("Failed to fetch analysis", e);
        }
    };

    const fetchAiInsights = async (hostname?: string) => {
        setAiLoading(true);
        setAiError(null);
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            setAiInsights({
                available: true,
                summary: 'Potential compromise sequence detected with auth failures and suspicious PowerShell execution.',
                root_cause: 'Likely credential guessing followed by execution via encoded PowerShell.',
                recommendations: [
                    'Reset affected credentials and enforce MFA.',
                    'Block suspicious IPs and review authentication logs.',
                    'Isolate host and perform memory triage.'
                ]
            });
            setAiLoading(false);
            return;
        }
        try {
            const res = await apiFetch(`/api/v1/ai/insights${hostname ? `?hostname=${hostname}` : ''}`, { auth: true });
            if (res.ok) {
                const json = await res.json();
                setAiInsights(json);
                if (json.error) setAiError(json.error);
            } else {
                setAiError('AI insights request failed');
            }
        } catch (e) {
            setAiError('AI insights error');
        } finally {
            setAiLoading(false);
        }
    };

    const fetchDatasets = async () => {
        setDatasetLoading(true);
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            setDatasets([
                { id: 'ds-1', name: 'Phishing Indicators', hostname: 'workstation-5', source: 'upload', record_count: 132, uploaded_at: new Date().toISOString(), hash: 'mockhash123' },
                { id: 'ds-2', name: 'Process Baseline', hostname: 'server-db', source: 'snapshot', record_count: 88, uploaded_at: new Date().toISOString(), hash: 'mockhash456' }
            ]);
            setDatasetLoading(false);
            return;
        }
        try {
            const res = await apiFetch('/api/v1/forensics/datasets', { auth: true });
            if (res.ok) {
                setDatasets(await res.json());
            }
        } catch (e) {
            console.error('Failed to fetch datasets', e);
        } finally {
            setDatasetLoading(false);
        }
    };

    const downloadExport = async (format: 'json' | 'csv' | 'pdf') => {
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            messageApi.success(`[DEMO] ${format.toUpperCase()} export generated`);
            return;
        }

        try {
            const res = await apiFetch(`/api/v1/forensics/export?format=${format}${selectedHost ? `&hostname=${selectedHost}` : ''}`, { auth: true });
            if (!res.ok) {
                messageApi.error('Export failed');
                return;
            }
            const blob = await res.blob();
            const dlUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = dlUrl;
            if (format === 'csv') a.download = 'analysis_timeline.csv';
            else if (format === 'pdf') a.download = 'forensics_report.pdf';
            else a.download = 'analysis.json';
            document.body.appendChild(a);
            a.click();
            a.remove();
        } catch (e) {
            messageApi.error('Export error');
        }
    };

    const handleJsonParse = () => {
        try {
            const parsed = JSON.parse(recordsText);
            if (!Array.isArray(parsed)) {
                messageApi.error('JSON must be an array of records');
                return;
            }
            setRawRecords(parsed);
            if (!datasetName) setDatasetName('dataset-json');
            messageApi.success(`Loaded ${parsed.length} records`);
        } catch {
            messageApi.error('Invalid JSON');
        }
    };

    const parseCsv = (text: string) => {
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        if (lines.length === 0) return [];
        const headers = lines[0].split(',').map(h => h.trim());
        return lines.slice(1).map(line => {
            const values = line.split(',');
            const record: any = {};
            headers.forEach((h, idx) => {
                record[h] = values[idx] ?? '';
            });
            return record;
        });
    };

    const handleFile = async (file: File) => {
        const text = await file.text();
        if (file.name.toLowerCase().endsWith('.json')) {
            try {
                const parsed = JSON.parse(text);
                if (!Array.isArray(parsed)) {
                    messageApi.error('JSON must be an array of records');
                    return false;
                }
                setRawRecords(parsed);
                if (!datasetName) setDatasetName(file.name.replace(/\.[^/.]+$/, ''));
                messageApi.success(`Loaded ${parsed.length} records`);
            } catch {
                messageApi.error('Invalid JSON file');
            }
        } else if (file.name.toLowerCase().endsWith('.csv')) {
            const parsed = parseCsv(text);
            setRawRecords(parsed);
            if (!datasetName) setDatasetName(file.name.replace(/\.[^/.]+$/, ''));
            messageApi.success(`Loaded ${parsed.length} records`);
        } else {
            messageApi.error('Only JSON or CSV files are supported');
        }
        return false;
    };

    const stringifyStable = (obj: any): string => {
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
            const keys = Object.keys(obj).sort();
            return `{${keys.map(k => `"${k}":${stringifyStable(obj[k])}`).join(',')}}`;
        }
        if (Array.isArray(obj)) {
            return `[${obj.map(stringifyStable).join(',')}]`;
        }
        return JSON.stringify(obj);
    };

    const normalizedRecords = useMemo(() => {
        const normalizeRecord = (record: any) => {
            const out: any = {};
            Object.entries(record || {}).forEach(([key, value]) => {
                let k = key;
                if (trimStrings) k = k.trim();
                if (lowercaseKeys) k = k.toLowerCase();
                let v: any = value;
                if (trimStrings && typeof v === 'string') v = v.trim();
                if (dropEmpty && (v === '' || v === null || v === undefined)) return;
                out[k] = v;
            });
            return out;
        };

        const normalized = rawRecords.map(normalizeRecord);
        if (!dedupe) return normalized;
        const seen = new Set<string>();
        const deduped: any[] = [];
        normalized.forEach((r) => {
            const h = stringifyStable(r);
            if (seen.has(h)) return;
            seen.add(h);
            deduped.push(r);
        });
        return deduped;
    }, [rawRecords, lowercaseKeys, trimStrings, dropEmpty, dedupe]);

    const uploadDataset = async () => {
        if (!datasetName || normalizedRecords.length === 0) {
            messageApi.error('Provide a dataset name and at least 1 record');
            return;
        }
        const payload = {
            name: datasetName,
            hostname: datasetHost,
            source: datasetSource,
            records: normalizedRecords
        };
        const demo = localStorage.getItem('demoMode') === 'true';
        if (demo) {
            messageApi.success('[DEMO] Dataset uploaded');
            fetchDatasets();
            return;
        }
        try {
            const res = await apiFetch('/api/v1/forensics/datasets', {
                method: 'POST',
                auth: true,
                json: payload
            });
            if (res.ok) {
                messageApi.success('Dataset uploaded');
                setRawRecords([]);
                setRecordsText('');
                fetchDatasets();
            } else {
                messageApi.error('Dataset upload failed');
            }
        } catch {
            messageApi.error('Dataset upload error');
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
        fetchEvidence();
        const interval = setInterval(fetchEvidence, 5000); // Poll every 5s
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        fetchAnalysis(selectedHost);
        const interval = setInterval(() => fetchAnalysis(selectedHost), 8000);
        return () => clearInterval(interval);
    }, [selectedHost]);

    useEffect(() => {
        fetchAiInsights(selectedHost);
        const interval = setInterval(() => fetchAiInsights(selectedHost), 15000);
        return () => clearInterval(interval);
    }, [selectedHost]);

    useEffect(() => {
        fetchDatasets();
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

        const token = getToken();
        try {
            const res = await apiFetch(`/api/v1/cases/${values.case_id}/evidence/${evidenceToLink.id}`, {
                method: 'POST',
                auth: true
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

        const token = getToken();
        try {
            const res = await apiFetch(`/api/v1/forensics/evidence/${record.id}/download`, {
                auth: true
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

    const datasetColumns = [
        { title: 'Name', dataIndex: 'name', key: 'name' },
        { title: 'Hostname', dataIndex: 'hostname', key: 'hostname' },
        { title: 'Source', dataIndex: 'source', key: 'source' },
        { title: 'Records', dataIndex: 'record_count', key: 'record_count' },
        {
            title: 'Uploaded',
            dataIndex: 'uploaded_at',
            key: 'uploaded_at',
            render: (ts: string) => ts ? new Date(ts).toLocaleString() : '-'
        },
        {
            title: 'Hash',
            dataIndex: 'hash',
            key: 'hash',
            render: (h: string) => <Text copyable ellipsis style={{ maxWidth: 120 }}>{h}</Text>
        }
    ];

    const mitreGraphOption = useMemo(() => {
        const mitre = analysis?.mitre || [];
        const timeline = analysis?.timeline || [];
        const nodes = mitre.map((m: any, idx: number) => ({
            id: m.technique_id || `${idx}`,
            name: `${m.technique_id} ${m.technique}`,
            value: m.tactic
        }));
        const edges: any[] = [];
        const events = timeline.filter((t: any) => t.mitre && t.mitre.technique_id);
        for (let i = 1; i < events.length; i++) {
            const source = events[i - 1].mitre.technique_id;
            const target = events[i].mitre.technique_id;
            if (source && target && source !== target) {
                edges.push({ source, target });
            }
        }
        if (edges.length === 0 && nodes.length > 1) {
            for (let i = 1; i < nodes.length; i++) {
                edges.push({ source: nodes[i - 1].id, target: nodes[i].id });
            }
        }
        return {
            tooltip: { trigger: 'item' },
            series: [
                {
                    type: 'graph',
                    layout: 'force',
                    roam: true,
                    data: nodes,
                    links: edges,
                    label: { show: true, color: '#e6edf3' },
                    lineStyle: { color: '#58a6ff' },
                    force: { repulsion: 200, edgeLength: 120 }
                }
            ]
        };
    }, [analysis]);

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
                    <Tabs
                        items={[
                            {
                                key: 'evidence',
                                label: 'Evidence',
                                children: (
                                    <Table
                                        dataSource={evidence}
                                        columns={columns}
                                        rowKey="id"
                                        loading={loading}
                                        pagination={{ pageSize: 12 }}
                                    />
                                )
                            },
                            {
                                key: 'analysis',
                                label: 'AI Analysis',
                                children: (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                                        <div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <Title level={4} style={{ color: '#f0f6fc', marginBottom: 0 }}>Risk Score</Title>
                                                <Select
                                                    value={selectedHost}
                                                    onChange={(value) => setSelectedHost(value)}
                                                    placeholder="Select Host"
                                                    style={{ width: 220 }}
                                                    options={Array.from(new Set(evidence.map((e: any) => e.hostname).filter(Boolean))).map(h => ({ label: h, value: h }))}
                                                />
                                            </div>
                                            <div style={{ marginTop: 16 }}>
                                                <Progress type="circle" percent={analysis?.risk_score || 0} strokeColor={analysis?.risk_score >= 80 ? '#f5222d' : analysis?.risk_score >= 60 ? '#faad14' : '#3fb950'} />
                                            </div>
                                            <Divider style={{ borderColor: '#30363d' }} />
                                            <Title level={5} style={{ color: '#f0f6fc' }}>MITRE ATT&CK Mapping</Title>
                                            <List
                                                dataSource={analysis?.mitre || []}
                                                renderItem={(item: any) => (
                                                    <List.Item style={{ borderColor: '#30363d' }}>
                                                        <Tag color="purple">{item.technique_id}</Tag>
                                                        <Text style={{ color: '#f0f6fc' }}>{item.technique}</Text>
                                                        <Text style={{ color: '#8b949e', marginLeft: 8 }}>({item.tactic})</Text>
                                                    </List.Item>
                                                )}
                                            />
                                        </div>
                                        <div>
                                            <Title level={4} style={{ color: '#f0f6fc' }}>Detected Anomalies</Title>
                                            <List
                                                dataSource={analysis?.anomalies || []}
                                                renderItem={(item: any) => (
                                                    <List.Item style={{ borderColor: '#30363d' }}>
                                                        <Tag color={item.severity === 'High' || item.severity === 'Critical' ? 'red' : item.severity === 'Medium' ? 'orange' : 'blue'}>
                                                            {item.severity}
                                                        </Tag>
                                                        <div>
                                                            <Text style={{ color: '#f0f6fc' }}>{item.title}</Text>
                                                            <div style={{ color: '#8b949e', fontSize: 12 }}>{item.details}</div>
                                                        </div>
                                                    </List.Item>
                                                )}
                                            />
                                        </div>
                                        <div className="glass-panel" style={{ padding: 16, borderRadius: 12, gridColumn: '1 / span 2' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <Title level={4} style={{ color: '#f0f6fc', margin: 0 }}>AI Brief</Title>
                                                <Button size="small" loading={aiLoading} onClick={() => fetchAiInsights(selectedHost)}>
                                                    Refresh AI
                                                </Button>
                                            </div>
                                            {aiError && (
                                                <Text style={{ color: '#faad14', display: 'block', marginTop: 8 }}>
                                                    {aiError}
                                                </Text>
                                            )}
                                            <Divider style={{ borderColor: '#30363d' }} />
                                            <Title level={5} style={{ color: '#f0f6fc' }}>Summary</Title>
                                            <Text style={{ color: '#8b949e' }}>{aiInsights?.summary || 'AI summary not available.'}</Text>
                                            <Divider style={{ borderColor: '#30363d' }} />
                                            <Title level={5} style={{ color: '#f0f6fc' }}>Root Cause</Title>
                                            <Text style={{ color: '#8b949e' }}>{aiInsights?.root_cause || 'Root cause not available.'}</Text>
                                            <Divider style={{ borderColor: '#30363d' }} />
                                            <Title level={5} style={{ color: '#f0f6fc' }}>Recommendations</Title>
                                            <List
                                                dataSource={aiInsights?.recommendations || []}
                                                locale={{ emptyText: 'No recommendations available.' }}
                                                renderItem={(item: any, idx: number) => (
                                                    <List.Item style={{ borderColor: '#30363d' }}>
                                                        <Tag color="blue">R{idx + 1}</Tag>
                                                        <Text style={{ color: '#f0f6fc' }}>{item}</Text>
                                                    </List.Item>
                                                )}
                                            />
                                        </div>
                                    </div>
                                )
                            },
                            {
                                key: 'datasets',
                                label: 'Datasets',
                                children: (
                                    <Space direction="vertical" size="large" style={{ width: '100%' }}>
                                        <div className="glass-panel" style={{ padding: 20, borderRadius: 12 }}>
                                            <Title level={4} style={{ color: '#f0f6fc', marginTop: 0 }}>Dataset Upload</Title>
                                            <Space wrap style={{ marginBottom: 12 }}>
                                                <Input
                                                    placeholder="Dataset name"
                                                    value={datasetName}
                                                    onChange={(e) => setDatasetName(e.target.value)}
                                                    style={{ width: 220 }}
                                                />
                                                <Select
                                                    value={datasetHost}
                                                    onChange={(value) => setDatasetHost(value)}
                                                    placeholder="Hostname (optional)"
                                                    style={{ width: 220 }}
                                                    options={Array.from(new Set(evidence.map((e: any) => e.hostname).filter(Boolean))).map(h => ({ label: h, value: h }))}
                                                />
                                                <Select
                                                    value={datasetSource}
                                                    onChange={(value) => setDatasetSource(value)}
                                                    style={{ width: 180 }}
                                                    options={[
                                                        { label: 'Upload', value: 'upload' },
                                                        { label: 'Snapshot', value: 'snapshot' },
                                                        { label: 'Import', value: 'import' }
                                                    ]}
                                                />
                                            </Space>

                                            <Space wrap style={{ marginBottom: 12 }}>
                                                <Upload beforeUpload={handleFile} showUploadList={false}>
                                                    <Button>Upload JSON/CSV</Button>
                                                </Upload>
                                                <Button onClick={handleJsonParse}>Parse JSON</Button>
                                                <Tooltip title="Dedupes based on normalized record hash">
                                                    <Space>
                                                        <Switch checked={dedupe} onChange={setDedupe} />
                                                        <Text style={{ color: '#8b949e' }}>Dedupe</Text>
                                                    </Space>
                                                </Tooltip>
                                                <Tooltip title="Normalize keys and trim strings">
                                                    <Space>
                                                        <Switch checked={lowercaseKeys} onChange={setLowercaseKeys} />
                                                        <Text style={{ color: '#8b949e' }}>Lowercase keys</Text>
                                                    </Space>
                                                </Tooltip>
                                                <Space>
                                                    <Switch checked={trimStrings} onChange={setTrimStrings} />
                                                    <Text style={{ color: '#8b949e' }}>Trim strings</Text>
                                                </Space>
                                                <Space>
                                                    <Switch checked={dropEmpty} onChange={setDropEmpty} />
                                                    <Text style={{ color: '#8b949e' }}>Drop empty</Text>
                                                </Space>
                                            </Space>

                                            <Input.TextArea
                                                value={recordsText}
                                                onChange={(e) => setRecordsText(e.target.value)}
                                                placeholder='Paste JSON array here (e.g. [{"key":"value"}])'
                                                rows={6}
                                                style={{ marginBottom: 12 }}
                                            />

                                            <Space wrap style={{ marginBottom: 12 }}>
                                                <Tag color="blue">Raw: {rawRecords.length}</Tag>
                                                <Tag color="green">Normalized: {normalizedRecords.length}</Tag>
                                                <Tag color="orange">Duplicates removed: {Math.max(0, rawRecords.length - normalizedRecords.length)}</Tag>
                                            </Space>
                                            <div>
                                                <Button type="primary" onClick={uploadDataset}>Upload Dataset</Button>
                                            </div>
                                        </div>

                                        <div className="glass-panel" style={{ padding: 20, borderRadius: 12 }}>
                                            <Title level={5} style={{ color: '#f0f6fc' }}>Datasets</Title>
                                            <Table
                                                dataSource={datasets}
                                                columns={datasetColumns}
                                                rowKey="id"
                                                loading={datasetLoading}
                                                pagination={{ pageSize: 6 }}
                                            />
                                        </div>
                                    </Space>
                                )
                            },
                            {
                                key: 'sequence',
                                label: 'Sequence Graph',
                                children: (
                                    <Space direction="vertical" size="large" style={{ width: '100%' }}>
                                        <div className="glass-panel" style={{ padding: 20, borderRadius: 12 }}>
                                            <Title level={4} style={{ color: '#f0f6fc' }}>MITRE Technique Sequence</Title>
                                            {analysis?.mitre?.length ? (
                                                <ReactECharts option={mitreGraphOption} style={{ height: 420, width: '100%' }} />
                                            ) : (
                                                <Text style={{ color: '#8b949e' }}>No MITRE techniques detected yet.</Text>
                                            )}
                                        </div>
                                        <div className="glass-panel" style={{ padding: 20, borderRadius: 12 }}>
                                            <Title level={5} style={{ color: '#f0f6fc' }}>Sequence Summary</Title>
                                            <Text style={{ color: '#8b949e' }}>
                                                The graph maps detected techniques over time. Use it to narrate the attack chain during your demo.
                                            </Text>
                                        </div>
                                    </Space>
                                )
                            },
                            {
                                key: 'timeline',
                                label: 'Infection Timeline',
                                children: (
                                    <Timeline mode="left">
                                        {(analysis?.timeline || []).map((event: any, idx: number) => (
                                            <Timeline.Item key={idx} color={event.severity === 'High' || event.severity === 'Critical' ? 'red' : event.severity === 'Medium' ? 'orange' : 'green'}>
                                                <Text type="secondary" style={{ fontSize: 12 }}>{new Date(event.timestamp).toLocaleString()}</Text>
                                                <br />
                                                <Text strong style={{ color: '#f0f6fc' }}>{event.title}</Text>
                                                <div style={{ color: '#8b949e', fontSize: 12 }}>{event.details}</div>
                                            </Timeline.Item>
                                        ))}
                                    </Timeline>
                                )
                            },
                            {
                                key: 'exports',
                                label: 'Exports',
                                children: (
                                    <Space direction="vertical" size="middle">
                                        <Text style={{ color: '#8b949e' }}>
                                            Generate court-ready exports with chain-of-custody integrity.
                                        </Text>
                                        <Space>
                                            <Button icon={<DownloadOutlined />} onClick={() => downloadExport('json')}>Export JSON</Button>
                                            <Button icon={<DownloadOutlined />} onClick={() => downloadExport('csv')}>Export CSV</Button>
                                            <Button icon={<DownloadOutlined />} onClick={() => downloadExport('pdf')}>Export PDF</Button>
                                        </Space>
                                    </Space>
                                )
                            }
                        ]}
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
