
'use client';
import React from 'react';
import { Table, Tag, Progress, Typography } from 'antd';

const { Text } = Typography;

const columns = [
    {
        title: 'Hostname',
        dataIndex: 'hostname',
        key: 'hostname',
        render: (text: string) => <Text strong style={{ color: '#58a6ff' }}>{text}</Text>
    },
    {
        title: 'Risk Score',
        key: 'score',
        render: (_: any, record: any) => {
            let score = Math.max(record.cpu_percent, record.memory_percent, record.disk_percent);
            if (record.vuln_count > 0) score += 20; // boost risk score
            score = Math.min(100, score);

            let color = 'green';
            if (score > 90) color = 'red';
            else if (score > 70) color = 'orange';
            return <Progress percent={Math.round(score)} steps={5} strokeColor={color} showInfo={false} size="small" />;
        }
    },
    {
        title: 'Vulns',
        dataIndex: 'vuln_count',
        key: 'vuln_count',
        render: (count: number) => (
            <Tag color={count > 0 ? 'red' : 'green'}>{count || 0}</Tag>
        )
    },
    {
        title: 'Top Issue',
        key: 'issue',
        render: (_: any, record: any) => {
            if (record.vuln_count > 0) return <Tag color="red">Vulnerable</Tag>;
            if (record.cpu_percent > 90) return <Tag color="red">Critical CPU</Tag>;
            if (record.disk_percent > 90) return <Tag color="orange">Disk Full</Tag>;
            if (record.memory_percent > 90) return <Tag color="gold">High Memory</Tag>;
            return <Tag color="green">Healthy</Tag>;
        }
    }
];

const RiskyAssetsTable = ({ data }: { data: any[] }) => {
    // Sort by risk (max util)
    const sorted = [...data].sort((a, b) => {
        const scoreA = Math.max(a.cpu_percent, a.memory_percent, a.disk_percent);
        const scoreB = Math.max(b.cpu_percent, b.memory_percent, b.disk_percent);
        return scoreB - scoreA;
    }).slice(0, 5); // Top 5

    return (
        <Table
            columns={columns}
            dataSource={sorted}
            pagination={false}
            size="small"
            rowKey="hostname"
            className="glass-table"
        />
    );
};

export default RiskyAssetsTable;
